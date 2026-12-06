import { computed, effect, inject, signal, untracked } from '@angular/core';
import { lastRepSets } from '../history/last-sets';
import { Exercise, MeasuredBy } from '../models/exercise';
import { allSteps, Step, stepExerciseIds } from '../models/workout';
import { ActiveRunService } from '../shared/run/active-run.service';
import { HistoryStore } from '../shared/state/history-store.service';
import { UndoService } from '../shared/undo/undo.service';
import { WorkoutView } from './workout-view';

/**
 * An exercise's details over the workout (RUN-9), and swapping it for another (RUN-11). Make it
 * in an injection context, with what puts focus back on the step's (i).
 */
export class WorkoutSwap {
    private readonly run = inject(ActiveRunService);
    private readonly view = inject(WorkoutView);
    private readonly history = inject(HistoryStore);
    private readonly undo = inject(UndoService);

    constructor(private readonly focusInfo: () => void) {
        // A swap's Undo goes as its step ends, rather than sitting over Pause all workout
        effect(() => {
            const step = this.view.stepKey();
            const offer = untracked(this.undo.offer);
            if (this.swapOffer && !this.swapOffer.steps.includes(step)) {
                if (offer?.id === this.swapOffer.id) {
                    untracked(() => this.undo.dismiss());
                }
                this.swapOffer = null;
            }
        });
    }

    /** The exercise whose details are open over the workout, which carries on underneath. */
    readonly exerciseInDetails = signal<Exercise | null>(null);
    /** The exercises in the workout as it runs, swaps and all, for Swap to say so (RUN-11). */
    readonly inWorkout = computed(() => {
        const running = this.run.running();
        return running ? allSteps(running).flatMap(stepExerciseIds) : [];
    });
    /** Whether those details are of the next step's exercise, opened during the rest before it. */
    private readonly detailsOfNext = signal(false);
    /**
     * Whether the exercise in the details can be swapped: not one skipped earlier and done
     * later (RUN-16), as a swap is from where the step is in the run.
     */
    readonly canSwap = computed(
        () => !(this.detailsOfNext() ? this.view.nextState() : this.view.state())?.later
    );
    /**
     * The step's exercise being swapped for another (RUN-11), while its dialog is open; `next`
     * for the step after the rest it was opened in.
     */
    readonly swapping = signal<{
        exercise: Exercise;
        measuredBy: MeasuredBy;
        next: boolean;
    } | null>(null);

    /**
     * The Undo bar's offer to take a swap back, and the steps it stays for: the one swapped,
     * and the rest before it where it was swapped then.
     */
    private swapOffer: { id: number | undefined; steps: string[] } | null = null;

    /** `next` for the exercise after a rest, from the Up next card under the ring. */
    showExercise(exercise: Exercise, next = false) {
        this.detailsOfNext.set(next);
        this.exerciseInDetails.set(exercise);
    }

    /** Back to the (i), or the Up next card, that opened the details. */
    closeExercise() {
        this.exerciseInDetails.set(null);
        this.focusInfo();
    }

    /**
     * Swap exercise, from the details: what to do instead (RUN-11), for a step measured as
     * the one being swapped is.
     */
    startSwap() {
        const exercise = this.exerciseInDetails();
        const target = exercise && this.swapTarget(exercise, this.detailsOfNext());
        this.exerciseInDetails.set(null);
        if (exercise && target) {
            this.swapping.set({
                exercise,
                measuredBy: target.step.kind === 'reps' ? 'reps' : 'timed',
                next: target.next,
            });
        } else {
            this.focusInfo();
        }
    }

    /**
     * The step to swap `exercise` on, if it's still to be done: with `next`, the one after
     * the rest, or this one if the rest has ended meanwhile; otherwise this one. `then` where
     * it's a pair's second exercise (BLD-19).
     */
    private swapTarget(exercise: Exercise, next: boolean) {
        const nextStep = this.view.nextState()?.step;
        if (next && nextStep && this.view.nextExercise()?.id === exercise.id) {
            return { step: nextStep, next: true, then: false };
        }
        const step = this.view.state()?.step;
        const then = step ? slotOf(step, exercise) : null;
        return step && then !== null ? { step, next: false, then } : null;
    }

    /**
     * Swaps the step (or, from a rest, the next one) for `replacement`, for the rest of the
     * run, with Undo to take it back until the step ends. If the step has finished meanwhile,
     * nothing is swapped, and the Undo bar says so.
     */
    swapFor(replacement: Exercise) {
        const swapping = this.swapping();
        const was = swapping?.exercise;
        this.swapping.set(null);
        const target = was && this.swapTarget(was, swapping.next);
        const next = target?.next && this.view.nextState();
        // Undo stays through the rest, then for the step swapped
        const steps = next ? [this.view.stepKey(), this.view.keyOf(next)] : [this.view.stepKey()];
        const swap = target
            ? this.run.swapExercise(
                  replacement,
                  lastRepSets(this.history.entries(), replacement.id, this.run.runId()),
                  target.next,
                  target.then
              )
            : null;
        if (swap && was) {
            this.undo.offerUndo({
                message: `Swapped to ${replacement.name}`,
                // Focus goes to the step's (i), below
                keepFocus: true,
                undo: () => {
                    this.run.undoSwap();
                    this.focusInfo();
                },
            });
            this.swapOffer = { id: this.undo.offer()?.id, steps };
        } else if (was) {
            this.undo.notify(`${was.name} has finished, so it wasn't swapped`);
        }
        this.focusInfo();
    }

    closeSwap() {
        this.swapping.set(null);
        this.focusInfo();
    }
}

/**
 * Which of a step's exercises `exercise` is: false for its own, true for a pair's second
 * (BLD-19), or null for neither.
 */
function slotOf(step: Step, exercise: Exercise): boolean | null {
    if (step.kind !== 'rest' && step.exerciseId === exercise.id) {
        return false;
    }
    return step.kind === 'reps' && step.then?.exerciseId === exercise.id ? true : null;
}
