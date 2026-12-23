import { RunningWorkout, runPlan, Step, trailingRestSeconds, workoutSeconds } from './workout';
import { repSetSeconds } from './workout-estimate';
import { WorkoutState } from './workout-state';

/**
 * About how many seconds of a workout are left from `state`, or null for one whose rounds
 * aren't counted. Timed steps and rests are as long as they are; a rep step is guessed at,
 * times `pace`, yours against the guess (see `repPace()`), and one taking longer than that has
 * nothing left of it. The rest at the end of the last round is skipped, so isn't counted. A
 * step done later (RUN-16) is on top of what the clock, held at `clock`, has to go.
 */
export function runSecondsLeft(
    workout: RunningWorkout,
    clock: WorkoutState,
    state: WorkoutState,
    pace: number
): number | null {
    if (workoutSeconds(workout) === Infinity) {
        return null;
    }
    const later = state.later ? stepSecondsLeft(state, pace) : 0;
    if (clock.phase === 'complete') {
        return later;
    }
    const { steps } = runPlan(workout);
    const secondsOf = (some: readonly Step[]) =>
        some.reduce((total, step) => total + expectedStepSeconds(step, pace), 0);
    const roundsAfter = workout.repeats - clock.round - 1;
    return (
        stepSecondsLeft(clock, pace) +
        secondsOf(steps.slice(clock.stepIndex + 1)) +
        roundsAfter * secondsOf(steps) -
        trailingRestSeconds(workout) +
        later
    );
}

function expectedStepSeconds(step: Step, pace: number): number {
    return step.kind === 'reps' ? repSetSeconds(step.reps) * pace : step.seconds;
}

function stepSecondsLeft({ step, phaseElapsedMs }: WorkoutState, pace: number): number {
    return step ? Math.max(0, expectedStepSeconds(step, pace) - phaseElapsedMs / 1000) : 0;
}
