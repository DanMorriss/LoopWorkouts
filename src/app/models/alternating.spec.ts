import { BUILT_IN_EXERCISES } from './built-in-exercises';
import { isAlternating, repIncrease } from './alternating';

describe('exercises done side to side', () => {
    it('are all built-in exercises', () => {
        const ids = new Set(BUILT_IN_EXERCISES.map((exercise) => exercise.id));
        for (const id of [
            'builtin:kettlebell-ballistic-row',
            'builtin:devils-halo',
            'builtin:kettlebell-around-the-world-dead-stop',
        ]) {
            expect(ids.has(id as `builtin:${string}`)).toBe(true);
            expect(isAlternating(id)).toBe(true);
        }
        expect(isAlternating('builtin:kettlebell-halo')).toBe(false);
        expect(isAlternating(undefined)).toBe(false);
    });

    it('go up 2 reps at a time, as does one done each side; others go up 1', () => {
        expect(repIncrease({ exerciseId: 'builtin:devils-halo' })).toBe(2);
        expect(repIncrease({ exerciseId: 'builtin:reverse-lunge', eachSide: true })).toBe(2);
        expect(repIncrease({ exerciseId: 'builtin:push-up' })).toBe(1);
        expect(repIncrease({})).toBe(1);
    });
});
