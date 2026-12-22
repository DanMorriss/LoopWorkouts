import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ExerciseEditorComponent } from '../shared/components/exercise-editor/exercise-editor.component';
import { FilterBarComponent } from '../shared/components/filter-bar/filter-bar.component';
import { kitOn, musclesOn } from '../shared/components/filter-bar/filter-on';
import { FilterSheetComponent } from '../shared/components/filter-sheet/filter-sheet.component';
import { BodyMapComponent } from '../shared/components/body-map/body-map.component';
import { Exercise, exercisePath, MuscleGroup } from '../models/exercise';
import { sessionsByExercise } from '../models/progress';
import { HistoryStore } from '../shared/state/history-store.service';
import { latestAndBest } from './progress-format';
import { blankOwnExercise, ExerciseStore } from '../shared/state/exercise-store.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import { parseMusclesParam, serialiseMusclesParam } from './muscle-filter-query';
import { listBackLink } from './list-from';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { SwipeBackDirective } from '../nav/swipe-back.directive';
import { exerciseCard } from './exercise-card/exercise-card.component';
import { ExerciseCardsComponent } from './exercise-cards/exercise-cards.component';
import { filterExercises } from './exercise-filter';
import { IconComponent } from '../shared/components/icon/icon.component';

/**
 * Every exercise, built-in and your own, to browse and search (EXR-6). The list can be cut
 * down to picked main muscles, and to what you can do with your equipment, which is remembered.
 * Hidden exercises are kept apart at the end. New makes an exercise of your own.
 */
@Component({
    selector: 'app-exercise-list',
    imports: [
        IconComponent,
        FilterBarComponent,
        FilterSheetComponent,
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
    protected readonly selectedMuscles = signal<MuscleGroup[]>([]);
    /** Opened from another page's muscle (`?from=plan`), which ‹ goes back to; else null. */
    private readonly from = this.route.snapshot.queryParamMap.get('from');
    protected readonly back = listBackLink(this.from);
    /**
     * What an exercise's page keeps, to come back to the list as it is: its search, muscles
     * and `from`.
     */
    protected readonly listQueryParams = computed(() => {
        const muscles = serialiseMusclesParam(this.selectedMuscles());
        const q = this.query();
        return {
            ...(q ? { q } : {}),
            ...(muscles ? { muscles } : {}),
            ...(this.back && this.from ? { from: this.from } : {}),
        };
    });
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
            muscles: this.selectedMuscles(),
            onlyMine: this.onlyMyEquipment(),
            myEquipment: this.myEquipment(),
        }).map(({ exercise, otherName }) => {
            const sessions = this.sessions().get(exercise.id);
            return {
                ...exerciseCard(exercise, otherName, queryParams),
                ...(sessions?.length ? { progress: latestAndBest(sessions, unit) } : {}),
            };
        });
    });

    constructor() {
        this.selectedMuscles.set(
            parseMusclesParam(this.route.snapshot.queryParamMap.get('muscles'))
        );
    }

    protected readonly shown = computed(() =>
        this.found().filter((c) => !this.exercises.isHidden(c.exercise.id))
    );
    protected readonly hidden = computed(() =>
        this.found().filter((c) => this.exercises.isHidden(c.exercise.id))
    );
    /** Each filter that's on; the search isn't one. */
    protected readonly filtersOn = computed(() => [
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
        this.keepInAddress({ q: next || null });
    }

    protected setMuscles(next: MuscleGroup[]) {
        this.selectedMuscles.set(next);
        this.keepInAddress({ muscles: serialiseMusclesParam(next) });
    }

    // In place of the list's address, so its page and the browser's Back come back to it as it is
    private keepInAddress(queryParams: Record<string, string | null>) {
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams,
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    private setOnlyMine(only: boolean) {
        this.settings.update({ onlyMyEquipment: only });
    }

    /** Takes every filter off, leaving the search. */
    protected clearFilters() {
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
