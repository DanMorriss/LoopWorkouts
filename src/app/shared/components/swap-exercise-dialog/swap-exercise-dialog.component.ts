import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DialogComponent } from '../dialog/dialog.component';
import {
    Equipment,
    Exercise,
    capitalise,
    EQUIPMENT_CHOICES,
    equipmentLabel,
    equipmentPhrases,
    exerciseHint,
    hasNoEquipment,
    MeasuredBy,
} from '../../../models/exercise';
import { searchExercises } from '../../../models/exercise-links';
import { closeness, SUGGESTIONS, swapSuggestions } from './swap-suggestions';
import { ExerciseStore } from '../../state/exercise-store.service';
import { HistoryStore } from '../../state/history-store.service';
import { SettingsStore } from '../../state/settings-store.service';
import { counted } from '../../format-count';
import { SearchFieldComponent } from '../search-field/search-field.component';
import { IconComponent } from '../icon/icon.component';

/** What to narrow by: not a bench or a rack, which go with something else. */
const KIT = EQUIPMENT_CHOICES.filter((piece) => piece !== 'bench' && piece !== 'rack');

/**
 * Something to do instead of a step's exercise: mid-workout (RUN-11), e.g. when the machine is
 * taken, or while setting a workout up (BLD-14): the closest few by the muscles they work,
 * doable with your equipment, and a search of the rest. A row of equipment
 * narrows it to what's free. Only exercises measured as the step
 * is (reps or time) are offered, as the step keeps its reps or time. Focus starts on its
 * title, so a phone's keyboard doesn't open over it, and is trapped inside while it's open;
 * ‹ Back, Escape or a click outside close it.
 * Where it's used, it has animate.leave="dialog-leave".
 */
@Component({
    selector: 'app-swap-exercise-dialog',
    imports: [DialogComponent, IconComponent, SearchFieldComponent],
    template: `
        <app-dialog labelledBy="swap-title" [width]="440" (closed)="closed.emit()">
            <h2 id="swap-title" class="swap__title">Swap {{ exercise().name }}</h2>
            @if (hint()) {
                <p class="swap__hint">{{ hint() }}</p>
            }

            <app-search-field
                class="swap__search"
                inputId="swap-search"
                label="Search exercises"
                [(value)]="query"
            />

            @if (kit().length > 1 && !searching()) {
                <div class="swap__kit" role="group" aria-label="Equipment">
                    @for (choice of kit(); track choice.value) {
                        <button
                            type="button"
                            class="swap__chip"
                            [attr.aria-pressed]="only() === choice.value"
                            (click)="only.set(choice.value)"
                        >
                            {{ choice.label }}
                        </button>
                    }
                </div>
            }

            @if (original(); as came) {
                <button type="button" class="btn-pill swap__back" (click)="picked.emit(came)">
                    <app-icon>undo</app-icon>
                    Put back {{ came.name }}
                </button>
            }

            <h3 class="swap__heading" id="swap-list-heading" aria-live="polite">
                {{ heading() }}
            </h3>
            @if (options().length) {
                <ul class="swap__options" aria-labelledby="swap-list-heading">
                    @for (option of options(); track option.id) {
                        <li>
                            <button
                                type="button"
                                class="menu__item swap__option"
                                (click)="picked.emit(option)"
                            >
                                <app-icon>swap_horiz</app-icon>
                                <span class="swap__text">
                                    @if ($first && !searching()) {
                                        <span class="swap__best"
                                            >Best match<span class="sr-only">: </span></span
                                        >
                                    }
                                    <span class="swap__name">{{ option.name }}</span>
                                    @if (inWorkout().includes(option.id)) {
                                        <span class="swap__detail"
                                            ><span class="sr-only">, </span>Already in this
                                            workout</span
                                        >
                                    }
                                    @if (hintOf(option); as line) {
                                        <span class="swap__detail">{{ line }}</span>
                                    }
                                </span>
                            </button>
                        </li>
                    }
                </ul>
            } @else {
                <p class="swap__none">{{ emptyText() }}</p>
            }
        </app-dialog>
    `,
    styleUrl: './swap-exercise-dialog.component.scss',
})
export class SwapExerciseDialogComponent {
    /** The step's exercise, to swap for another. */
    readonly exercise = input.required<Exercise>();
    /** How the step is measured, which what it's swapped for must be too. */
    readonly measuredBy = input.required<MeasuredBy>();
    /** A line under the title on what swapping does, e.g. "For the rest of this workout." */
    readonly hint = input('');
    /**
     * The exercises in the workout, each said to be in it already: the same exercise twice is
     * often meant, so it's said, not stopped.
     */
    readonly inWorkout = input<readonly string[]>([]);
    /** The exercise it was swapped from for good (LIB-14), to put back; null for none. */
    readonly original = input<Exercise | null>(null);
    readonly closed = output<void>();
    readonly picked = output<Exercise>();

    private readonly exercises = inject(ExerciseStore);
    private readonly history = inject(HistoryStore);
    private readonly myEquipment = inject(SettingsStore).myEquipment;
    protected readonly query = signal('');
    /** The equipment to offer exercises for, or null for any. */
    protected readonly only = signal<Equipment | null>(null);

    /** Under an exercise's name: how close it is and what it needs, or when searching, its muscles. */
    protected hintOf(option: Exercise): string {
        if (this.searching()) {
            return exerciseHint(option);
        }
        const needs = equipmentPhrases(option.equipment).map(capitalise).join(', ');
        return [closeness(this.exercise(), option), needs].filter((part) => part).join(' · ');
    }

    /** Exercises it could be swapped for: the same measure, not hidden, not itself. */
    private readonly candidates = computed(() =>
        this.exercises
            .exercises()
            .filter(
                (exercise) =>
                    exercise.measuredBy === this.measuredBy() && exercise.id !== this.exercise().id
            )
    );
    private readonly done = computed(() => [
        ...new Set(
            this.history
                .entries()
                .flatMap((entry) => (entry.sets ?? []).flatMap((set) => set.exerciseId ?? []))
        ),
    ]);
    private readonly closest = (myEquipment: readonly Equipment[], limit?: number) =>
        swapSuggestions(
            this.exercise(),
            this.measuredBy(),
            this.candidates().filter((exercise) => !this.exercises.isHidden(exercise.id)),
            myEquipment,
            { done: this.done(), inWorkout: this.inWorkout(), limit }
        );
    private readonly withMyEquipment = computed(() => this.closest(this.myEquipment()));
    /**
     * Whether none of the closest can be done with your equipment, so they're offered
     * whatever they need rather than nothing, e.g. only kettlebells for a chainsaw row.
     */
    private readonly beyondMyEquipment = computed(
        () => this.withMyEquipment().length === 0 && this.myEquipment().length > 0
    );
    /** Everything it could be swapped for by its muscles, closest first. */
    private readonly pool = computed(() =>
        this.closest(this.beyondMyEquipment() ? [] : this.myEquipment(), Infinity)
    );
    /** What the pool needs, to narrow it by: "Any", then each piece of equipment in it. */
    protected readonly kit = computed(() => {
        const pieces = ['none' as const, ...KIT].filter((piece) =>
            this.pool().some((exercise) => needs(exercise, piece))
        );
        return pieces.length > 1
            ? [
                  { value: null, label: 'Any' },
                  ...pieces.map((value) => ({
                      value,
                      label: value === 'none' ? 'No equipment' : equipmentLabel(value),
                  })),
              ]
            : [];
    });
    private readonly suggestions = computed(() => {
        const only = this.only();
        return this.pool()
            .filter((exercise) => only === null || needs(exercise, only))
            .slice(0, SUGGESTIONS);
    });
    /** Found by name as the picker finds them: hidden ones only when named in full. */
    private readonly found = computed(() => {
        const typed = this.query().trim();
        return searchExercises(typed, this.exercises.shownFor(typed, this.candidates())).map(
            (match) => match.exercise
        );
    });
    protected readonly searching = computed(() => this.query().trim() !== '');

    protected readonly options = computed(() =>
        this.searching() ? this.found() : this.suggestions()
    );
    protected readonly heading = computed(() =>
        this.searching()
            ? counted(this.found().length, 'match', 'matches')
            : this.beyondMyEquipment()
              ? 'Same muscles, needing other equipment'
              : hasNoEquipment(this.myEquipment())
                ? 'Same muscles, needing no equipment'
                : this.myEquipment().length
                  ? 'Same muscles, with your equipment'
                  : 'Same muscles'
    );
    protected readonly emptyText = computed(() =>
        this.searching()
            ? `No exercise measured in ${this.measuredBy() === 'reps' ? 'reps' : 'time'} matches that.`
            : 'Nothing else works the same muscles. Search for one above.'
    );
}

/** Whether an exercise can be done with a piece of equipment, or with none of it. */
function needs(exercise: Exercise, piece: Equipment): boolean {
    return exercise.equipment.flat().includes(piece);
}
