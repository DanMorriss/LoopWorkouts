import { BUILT_IN_EXERCISES } from './built-in-exercises';
import { BUILT_IN_WORKOUTS } from './built-in-workouts';
import { isOneSided, ONE_SIDED_EXERCISES, repIncrease } from './one-sided';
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
});
