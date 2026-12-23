import { makeWorkout, reps, rest, work } from '../shared/testing/make-workout';
import { runSecondsLeft } from './run-progress';
import { UNTIL_STOPPED } from './workout';
import { workoutStateAt } from './workout-state';

describe('runSecondsLeft', () => {
    const left = (
        workout: ReturnType<typeof makeWorkout>,
        elapsedMs: number,
        { done = 0, pace = 1 } = {}
    ) => {
        const state = workoutStateAt(workout, elapsedMs, done);
        return runSecondsLeft(workout, state, state, pace);
    };

    it("is what's left on the clock of timed steps, without the last rest", () => {
        const workout = makeWorkout({ workSeconds: 30, restSeconds: 10, repeats: 3 });
        expect(left(workout, 0)).toBe(110);
        expect(left(workout, 35_000)).toBe(75);
        expect(left(workout, 110_000)).toBe(0);
    });

    // 10 reps are guessed at 35 seconds
    const mixed = makeWorkout({ steps: [work(30), reps(10), rest(20)], repeats: 2 });

    it('guesses at the rep steps to go, at your pace', () => {
        expect(left(mixed, 0)).toBe(30 + 35 + 20 + 30 + 35);
        expect(left(mixed, 0, { pace: 2 })).toBe(30 + 70 + 20 + 30 + 70);
    });

    it('counts a rep step down as it goes, and stops at nothing left of it', () => {
        expect(left(mixed, 30_000 + 15_000)).toBe(20 + 20 + 30 + 35);
        expect(left(mixed, 30_000 + 90_000)).toBe(20 + 30 + 35);
        // Done: the clock carries on from where it stopped
        expect(left(mixed, 30_000, { done: 1 })).toBe(20 + 30 + 35);
    });

    it('adds a step done later to what the clock, held, has to go', () => {
        const clock = workoutStateAt(mixed, 30_000, 1);
        const later = { ...workoutStateAt(mixed, 10_000), later: true as const };
        expect(runSecondsLeft(mixed, clock, later, 1)).toBe(20 + 20 + 30 + 35);
    });

    it('is unknown when rounds go on until stopped', () => {
        expect(left(makeWorkout({ repeats: UNTIL_STOPPED }), 5000)).toBeNull();
    });
});
