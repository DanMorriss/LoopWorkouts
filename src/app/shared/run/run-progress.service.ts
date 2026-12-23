import { computed, inject, Service } from '@angular/core';
import { runSecondsLeft } from '../../models/run-progress';
import { repStepsPerRound } from '../../models/workout';
import { estimateText } from '../../models/workout-estimate';
import { formatSeconds } from '../format-time';
import { WorkoutEstimates } from '../state/workout-estimates.service';
import { WorkoutStore } from '../state/workout-store.service';
import { ActiveRunService } from './active-run.service';

/**
 * How far through the workout going is (RUN-17): the time done, pauses left out, and the time
 * left. That's to the second with a time limit or only timed steps, and otherwise about how many
 * minutes, at your own pace on its rep steps once you've done it before. One that runs until
 * stopped has only the time done.
 */
@Service()
export class RunProgress {
    private readonly run = inject(ActiveRunService);
    private readonly store = inject(WorkoutStore);
    private readonly estimates = inject(WorkoutEstimates);

    private readonly doneMs = computed(() => {
        const state = this.run.state();
        const elapsedMs = this.run.elapsedMs();
        return elapsedMs === null
            ? 0
            : Math.max(
                  0,
                  // A step done later has a clock of its own while it's on
                  elapsedMs +
                      this.store.activeOffClockMs() +
                      (state?.later ? state.phaseElapsedMs : 0)
              );
    });

    private readonly secondsLeft = computed(() => {
        const limitMs = this.run.timeLeftMs();
        if (limitMs !== null) {
            return limitMs / 1000;
        }
        const workout = this.run.running();
        const clock = this.run.clockState();
        const state = this.run.state();
        return workout && clock && state
            ? runSecondsLeft(workout, clock, state, this.estimates.paceOf(workout.id))
            : null;
    });

    /** Whether the time left is known, rather than guessed at for its rep steps. */
    private readonly exact = computed(() => {
        const workout = this.run.running();
        return this.run.timeLeftMs() !== null || (!!workout && repStepsPerRound(workout) === 0);
    });

    /** From 0 to 1, or null for a workout that runs until stopped. */
    readonly fraction = computed(() => {
        const left = this.secondsLeft();
        if (left === null) {
            return null;
        }
        const done = this.doneMs() / 1000;
        return left <= 0 ? 1 : done / (done + left);
    });

    /** e.g. "12 min done", or to the second, "02:05 done". */
    readonly done = computed(() => {
        const seconds = Math.floor(this.doneMs() / 1000);
        if (this.exact() && this.secondsLeft() !== null) {
            return `${formatSeconds(seconds)} done`;
        }
        // Whole minutes gone, so never more than have been
        const minutes = Math.floor(seconds / 60);
        return `${estimateText({ seconds: minutes * 60, basis: 'clock' }).short} done`;
    });

    /**
     * e.g. "about 18 min left", or to the second, "12:34 left". Once a time limit's run out
     * part-way through a timed exercise, which runs on to its end, "Time's up · finish this
     * one". '' for one that runs until stopped, and at the end.
     */
    readonly left = computed(() => {
        const seconds = this.secondsLeft();
        if (seconds === null || this.run.state()?.phase === 'complete') {
            return '';
        }
        if (this.run.timeLeftMs() === 0) {
            return "Time's up · finish this one";
        }
        return this.exact()
            ? `${formatSeconds(Math.ceil(seconds))} left`
            : `${estimateText({ seconds, basis: 'guess' }).text.toLowerCase()} left`;
    });

    /** The last 10 seconds of a time limit, as the countdown beeps. */
    readonly nearlyUp = computed(() => {
        const ms = this.run.timeLeftMs();
        return ms !== null && ms <= 10_000;
    });
}
