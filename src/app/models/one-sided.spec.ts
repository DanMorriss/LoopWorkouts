import { BUILT_IN_EXERCISES } from './built-in-exercises';
import { BUILT_IN_WORKOUTS } from './built-in-workouts';
import { evenReps, isOneSided, ONE_SIDED_EXERCISES, repIncrease, repsInTwos } from './one-sided';
import { allSteps } from './workout';

describe('exercises worked one side at a time', () => {
    it('are all built-in exercises', () => {
        const ids = new Set<string>(BUILT_IN_EXERCISES.map((exercise) => exercise.id));
        for (const id of ONE_SIDED_EXERCISES) {
            expect(ids.has(id), id).toBe(true);
        }
        expect(isOneSided('builtin:devils-halo')).toBe(true);
        expect(isOneSided('builtin:goblet-squat')).toBe(false);
        expect(isOneSided(undefined)).toBe(false);
    });

    it('go up 2 reps with both sides counted together, and 1 a side with Each side on', () => {
        expect(repIncrease({ exerciseId: 'builtin:devils-halo' })).toBe(2);
        expect(repIncrease({ exerciseId: 'builtin:reverse-lunge' })).toBe(2);
        expect(repIncrease({ exerciseId: 'builtin:reverse-lunge', eachSide: true })).toBe(1);
        expect(repIncrease({ exerciseId: 'builtin:push-up' })).toBe(1);
        expect(repIncrease({})).toBe(1);
    });

    it('go up 2 in a pair where either of its two is one-sided (BLD-19)', () => {
        const then = { name: 'Reverse lunge', exerciseId: 'builtin:reverse-lunge' };
        expect(repIncrease({ exerciseId: 'builtin:push-up', then })).toBe(2);
        expect(repIncrease({ exerciseId: 'builtin:push-up', then, eachSide: true })).toBe(1);
    });

    it('include the ones of your own handed in', () => {
        const own = new Set(['my-row']);
        expect(isOneSided('my-row')).toBe(false);
        expect(isOneSided('my-row', own)).toBe(true);
        expect(isOneSided('builtin:devils-halo', own)).toBe(true);
        expect(repsInTwos({ exerciseId: 'my-row' }, own)).toBe(true);
        expect(repsInTwos({ exerciseId: 'my-row', eachSide: true }, own)).toBe(false);
        expect(repIncrease({ exerciseId: 'my-row' }, own)).toBe(2);
        expect(repIncrease({ exerciseId: 'my-press' }, own)).toBe(1);
        const then = { exerciseId: 'my-row' };
        expect(repIncrease({ exerciseId: 'builtin:push-up', then }, own)).toBe(2);
    });

    it('are given an even number of reps in the ready-made workouts, unless done each side', () => {
        for (const workout of BUILT_IN_WORKOUTS) {
            for (const step of allSteps(workout)) {
                if (step.kind === 'reps' && !step.eachSide && isOneSided(step.exerciseId)) {
                    const counts = step.sets?.map((set) => set.reps) ?? [step.reps];
                    expect(
                        counts.every((reps) => reps % 2 === 0),
                        `${workout.title}: ${step.name}`
                    ).toBe(true);
                }
            }
        }
    });

    it('offer only even reps on a wheel where they go in twos, keeping an odd number already set', () => {
        expect(repsInTwos({ exerciseId: 'builtin:devils-halo' })).toBe(true);
        expect(repsInTwos({ exerciseId: 'builtin:devils-halo', eachSide: true })).toBe(false);
        expect(repsInTwos({ exerciseId: 'builtin:push-up' })).toBe(false);

        const options = [0, 1, 2, 3, 4, 5, 6].map((value) => ({ value, label: String(value) }));
        expect(evenReps(options, []).map((o) => o.value)).toEqual([0, 2, 4, 6]);
        expect(evenReps(options, [5, 4]).map((o) => o.value)).toEqual([0, 2, 4, 5, 6]);
    });
});
