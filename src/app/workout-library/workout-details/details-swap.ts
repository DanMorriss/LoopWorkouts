import { computed, inject, signal } from '@angular/core';
import { Exercise, MeasuredBy } from '../../models/exercise';
import { exerciseIn } from '../../models/kept-swap';
import { lastRepSets } from '../../models/last-sets';
import { allSteps, stepExerciseIds, Workout } from '../../models/workout';
import {
    OutlineSwap,
    swapKey,
} from '../../shared/components/workout-outline/workout-outline.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { ExerciseStore } from '../../shared/state/exercise-store.service';
import { HistoryStore } from '../../shared/state/history-store.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { UndoService } from '../../shared/undo/undo.service';

/**
 * Swapping a workout's exercises on its Details (LIB-14), before starting it: kept for next
 * time, on a ready-made one too, where each says what it was and can be put back. Make it in
 * an injection context.
 */
export class DetailsSwap {
    private readonly exercises = inject(ExerciseStore);
    private readonly history = inject(HistoryStore);
    private readonly workouts = inject(WorkoutStore);
    private readonly undo = inject(UndoService);
    private readonly focusAfterRender = injectFocusAfterRender();

    constructor(private readonly workout: () => Workout | null) {}

    private readonly steps = computed(() => {
        const workout = this.workout();
        return workout ? allSteps(workout) : [];
    });
    /** What each exercise swapped on a ready-made workout was, by `swapKey()`. */
    readonly from = computed(
        () =>
            new Map(
                this.steps().flatMap((step, index) =>
                    [false, true].flatMap((then): [string, string][] => {
                        const came = this.cameWith({ index, then });
                        return came && came.id !== exerciseIn(step, then)?.id
                            ? [[swapKey({ index, then }), came.name]]
                            : [];
                    })
                )
            )
    );
    /** Its exercises, for the dialog to say which are in it already. */
    readonly inWorkout = computed(() => this.steps().flatMap(stepExerciseIds));
    /** The exercise being swapped, while the dialog's open. */
    readonly swapping = signal<{
        slot: OutlineSwap;
        exercise: Exercise;
        measuredBy: MeasuredBy;
        /** What it was before it was swapped, to put back. */
        original: Exercise | null;
    } | null>(null);

    open(slot: OutlineSwap) {
        const step = this.steps()[slot.index];
        const exercise = this.exercises.byId(exerciseIn(step, slot.then)?.id ?? '');
        if (!exercise) {
            return;
        }
        const came = this.from().has(swapKey(slot)) ? this.cameWith(slot) : undefined;
        this.swapping.set({
            slot,
            exercise,
            measuredBy: step.kind === 'reps' ? 'reps' : 'timed',
            original: (came && this.exercises.byId(came.id)) ?? null,
        });
    }

    /** Swaps it, or puts it back, saying so with Undo, and focus back on its button. */
    pick(replacement: Exercise) {
        const swapping = this.swapping();
        const workout = this.workout();
        this.swapping.set(null);
        if (!swapping || !workout) {
            return;
        }
        const { slot, original } = swapping;
        const focus = () => this.focusAfterRender(swapKey(slot));
        const takeBack = this.workouts.swapExercise(
            workout.id,
            slot.index,
            replacement,
            lastRepSets(this.history.entries(), replacement.id, null),
            slot.then
        );
        this.undo.offerUndo({
            message:
                replacement.id === original?.id
                    ? `${replacement.name} put back`
                    : `Swapped to ${replacement.name}`,
            keepFocus: true,
            undo: () => {
                takeBack();
                focus();
            },
        });
        focus();
    }

    close() {
        const slot = this.swapping()?.slot;
        this.swapping.set(null);
        if (slot) {
            this.focusAfterRender(swapKey(slot));
        }
    }

    private cameWith({ index, then }: OutlineSwap) {
        return this.workouts.cameWith(this.workout()?.id ?? '', index, then);
    }
}
