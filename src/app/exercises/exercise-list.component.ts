import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ExerciseEditorComponent } from '../shared/components/exercise-editor/exercise-editor.component';
import { FilterBarComponent } from '../shared/components/filter-bar/filter-bar.component';
import { choicesOn, kindOn, kitOn, musclesOn } from '../shared/components/filter-bar/filter-on';
import { FilterChoicesComponent } from '../shared/components/filter-choices/filter-choices.component';
import { FilterSheetComponent } from '../shared/components/filter-sheet/filter-sheet.component';
import { KindSwitchComponent } from '../shared/components/kind-switch/kind-switch.component';
import { BodyMapComponent } from '../shared/components/body-map/body-map.component';
import { Exercise, exercisePath, MuscleGroup } from '../models/exercise';
import { Place, PLACE_CHOICES } from '../models/place';
import { sessionsByExercise } from '../models/progress';
import { PUSH_PULL_CHOICES, PushPull } from '../models/push-pull';
import { WorkoutKind } from '../models/workout-kind';
import { HistoryStore } from '../shared/state/history-store.service';
import { latestAndBest } from './progress-format';
import { blankOwnExercise, ExerciseStore } from '../shared/state/exercise-store.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import {
    listQueryParams,
    parseKindParam,
    parseMovementParam,
    parseMusclesParam,
    parsePlaceParam,
} from './filter-query';
import { listBackLink } from './list-from';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { SwipeBackDirective } from '../nav/swipe-back.directive';
import { exerciseCard } from './exercise-card/exercise-card.component';
import { ExerciseCardsComponent } from './exercise-cards/exercise-cards.component';
import { filterExercises } from './exercise-filter';
import { IconComponent } from '../shared/components/icon/icon.component';

/**
 * Every exercise, built-in and your own, to browse and search (EXR-6). The list can be cut
 * down to stretches or all but them, to those for home or a gym, to pushes or pulls, to picked
 * main muscles, and to what you can do with your equipment, which is remembered.
 * Hidden exercises are kept apart at the end. New makes an exercise of your own.
 */
@Component({
    selector: 'app-exercise-list',
    imports: [
        IconComponent,
        FilterBarComponent,
        FilterChoicesComponent,
        FilterSheetComponent,
        KindSwitchComponent,
        BodyMapComponent,
        ExerciseEditorComponent,
        ExerciseCardsComponent,
        TopBarComponent,
        SwipeBackDirective,
    ],
    templateUrl: './exercise-list.component.html',
    styleUrl: './exercise-list.component.scss',
})
export class ExerciseListComponent {
    private readonly exercises = inject(ExerciseStore);
    private readonly settings = inject(SettingsStore);
    private readonly history = inject(HistoryStore);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);

    /** What's typed in the search, kept in the address (`?q=`) as the muscles are. */
    protected readonly query = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
    /** Main muscles the list is cut down to, or empty for all. */
    protected readonly selectedMuscles = signal(
        parseMusclesParam(this.route.snapshot.queryParamMap.get('muscles'))
    );
    /** All, Training or Stretches, kept in the address too (`?kind=`). */
    protected readonly kind = signal(parseKindParam(this.route.snapshot.queryParamMap.get('kind')));
    /** At home or Gym, one at most, kept there too (`?where=`), or empty for both. */
    protected readonly place = signal(
        parsePlaceParam(this.route.snapshot.queryParamMap.get('where'))
    );
    protected readonly placeChoices = PLACE_CHOICES;
    /** Push, pull or both, kept in the address too (`?movement=`), or empty for all. */
    protected readonly movement = signal(
        parseMovementParam(this.route.snapshot.queryParamMap.get('movement'))
    );
    protected readonly pushPullChoices = PUSH_PULL_CHOICES;
    /** Opened from another page's muscle (`?from=plan`), which ‹ goes back to; else null. */
    private readonly from = this.route.snapshot.queryParamMap.get('from');
    protected readonly back = listBackLink(this.from);
    /**
     * What an exercise's page keeps, to come back to the list as it is: its search, filters
     * and `from`.
     */
    protected readonly listQueryParams = computed(() =>
        listQueryParams({
            query: this.query(),
            kind: this.kind(),
            place: this.place(),
            movement: this.movement(),
            muscles: this.selectedMuscles(),
            from: this.back && this.from,
        })
    );
    protected readonly hiddenOpen = signal(false);
    /** Whether the Filters sheet is open. */
    protected readonly filtersOpen = signal(false);
    protected readonly filterBar = viewChild.required(FilterBarComponent);
    /** Whether the body map is open in it to pick muscles on; the chips do the same. */
    protected readonly mapOpen = signal(false);
    /** A blank exercise of your own in the editor, made when it's saved. */
    protected readonly drafting = signal(false);
    protected readonly draft = blankOwnExercise();

    protected readonly myEquipment = this.settings.myEquipment;
    protected readonly onlyMyEquipment = this.settings.onlyMyEquipment;

    /** Each exercise's sessions in the history, newest first. */
    private readonly sessions = computed(() => sessionsByExercise(this.history.entries()));

    /** Best match first while searching, otherwise A to Z. */
    private readonly found = computed(() => {
        const queryParams = this.listQueryParams();
        const unit = this.settings.weightUnit();
        return filterExercises(this.exercises.exercises(), {
            query: this.query(),
            kind: this.kind(),
            place: this.place()[0] ?? null,
            pushPull: this.movement(),
            muscles: this.selectedMuscles(),
            onlyMine: this.onlyMyEquipment(),
            myEquipment: this.myEquipment(),
            trainsAtHome: this.settings.trainAt() === 'home',
        }).map(({ exercise, otherName }) => {
            const sessions = this.sessions().get(exercise.id);
            return {
                ...exerciseCard(exercise, otherName, queryParams),
                ...(sessions?.length ? { progress: latestAndBest(sessions, unit) } : {}),
            };
        });
    });

    protected readonly shown = computed(() =>
        this.found().filter((c) => !this.exercises.isHidden(c.exercise.id))
    );
    protected readonly hidden = computed(() =>
        this.found().filter((c) => this.exercises.isHidden(c.exercise.id))
    );
    /** Each filter that's on; the search isn't one. */
    protected readonly filtersOn = computed(() => [
        ...kindOn(this.kind(), () => this.setKind('all')),
        ...choicesOn(PLACE_CHOICES, this.place(), (left) => this.setPlace(left)),
        ...choicesOn(PUSH_PULL_CHOICES, this.movement(), (left) => this.setMovement(left)),
        ...musclesOn(this.selectedMuscles(), (left) => this.setMuscles(left)),
        ...(this.onlyMyEquipment() ? [kitOn(() => this.setOnlyMine(false))] : []),
    ]);
    protected readonly filtered = computed(
        () => this.query().trim() !== '' || this.filtersOn().length > 0
    );

    protected pickMuscle(muscle: MuscleGroup) {
        const next = this.selectedMuscles().includes(muscle)
            ? this.selectedMuscles().filter((picked) => picked !== muscle)
            : [...this.selectedMuscles(), muscle];
        this.setMuscles(next);
    }

    protected setQuery(next: string) {
        this.query.set(next);
        this.keepInAddress();
    }

    protected setMuscles(next: MuscleGroup[]) {
        this.selectedMuscles.set(next);
        this.keepInAddress();
    }

    protected setKind(next: WorkoutKind) {
        this.kind.set(next);
        this.keepInAddress();
    }

    protected setPlace(next: Place[]) {
        this.place.set(next);
        this.keepInAddress();
    }

    protected setMovement(next: PushPull[]) {
        this.movement.set(next);
        this.keepInAddress();
    }

    // In place of the list's address, so its page and the browser's Back come back to it as it
    // is. All of it each time, as Clear all changes several at once and only the last one lands
    private keepInAddress() {
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: this.listQueryParams(),
            replaceUrl: true,
        });
    }

    private setOnlyMine(only: boolean) {
        this.settings.update({ onlyMyEquipment: only });
    }

    /** Takes every filter off, leaving the search. */
    protected clearFilters() {
        this.setKind('all');
        this.setPlace([]);
        this.setMovement([]);
        this.setMuscles([]);
        this.setOnlyMine(false);
    }

    /** The search too; focus goes to Filters, as Clear all goes with them. */
    protected clearAll() {
        this.setQuery('');
        this.clearFilters();
        this.filterBar().focusFilters();
    }

    protected made(exercise: Exercise) {
        this.drafting.set(false);
        void this.router.navigateByUrl(exercisePath(exercise));
    }

    protected closeDraft() {
        this.drafting.set(false);
        document.getElementById('exercise-list-new')?.focus();
    }
}
