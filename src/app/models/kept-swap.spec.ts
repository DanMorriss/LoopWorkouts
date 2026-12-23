import { exerciseIn, isKeptSwap, KeptSwap, withKeptSwaps } from './kept-swap';
import { readReadyMadeChange } from './ready-made-change';
import { allSteps, RepStep, Step } from './workout';

describe('kept swaps (LIB-14)', () => {
    const pair: RepStep = {
        kind: 'reps',
        reps: 8,
        name: 'Clean',
        exerciseId: 'builtin:clean',
        then: { name: 'Press', exerciseId: 'builtin:press' },
    };
    const plank: Step = { kind: 'work', seconds: 45, name: 'Plank', exerciseId: 'builtin:plank' };
    const workout = {
        blocks: [{ kind: 'group' as const, rounds: 3, restSeconds: 60, steps: [pair, plank] }],
    };
    const swap = (over: Partial<KeptSwap> = {}): KeptSwap => ({
        step: 0,
        exerciseId: 'builtin:clean',
        to: { id: 'builtin:row', name: 'Row' },
        ...over,
    });

    it("are made on the step, or a pair's second, keeping its reps or time", () => {
        const [first, second] = allSteps(
            withKeptSwaps(
                workout,
                [
                    swap(),
                    swap({
                        then: true,
                        exerciseId: 'builtin:press',
                        to: { id: 'own', name: 'Old' },
                    }),
                    swap({ step: 1, exerciseId: 'builtin:plank', to: { id: 'b', name: 'Bear' } }),
                ],
                (id) => (id === 'own' ? 'Renamed' : undefined)
            )
        );

        expect(exerciseIn(first)).toEqual({ id: 'builtin:row', name: 'Row' });
        expect(exerciseIn(first, true)).toEqual({ id: 'own', name: 'Renamed' });
        expect(second).toEqual({ ...plank, exerciseId: 'b', name: 'Bear' });
    });

    it('are left out of a step that no longer comes with that exercise', () => {
        expect(withKeptSwaps(workout, [swap({ exerciseId: 'builtin:gone' })])).toEqual(workout);
    });

    it('are read from a saved record, without any that is not usable', () => {
        const bad = [{ ...swap(), step: -1 }, { ...swap(), to: { id: '' } }, null];
        expect(bad.some(isKeptSwap)).toBe(false);

        const record = { id: 'builtin:gym-legs', updatedAt: 1, steps: [] };
        expect(readReadyMadeChange({ ...record, swaps: [swap(), ...bad] })?.swaps).toEqual([
            swap(),
        ]);
        expect(readReadyMadeChange(record)).not.toHaveProperty('swaps');
    });
});
