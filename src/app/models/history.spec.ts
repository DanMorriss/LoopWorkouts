import {
    isLoggedSet,
    LoggedSet,
    perExercise,
    repSetsOfStep,
    setChanges,
    withSetChanges,
} from './history';

describe('correcting sets', () => {
    const lunge = (side: 'left' | 'right', reps: number, weight?: number): LoggedSet => ({
        round: 0,
        step: 1,
        side,
        name: 'Lunge',
        reps,
        ...(weight === undefined ? {} : { weight }),
    });
    const sets: LoggedSet[] = [
        { round: 0, step: 0, name: 'Plank', seconds: 30 },
        lunge('left', 10, 20),
        lunge('right', 10, 20),
        lunge('left', 8),
        lunge('right', 9),
        { round: 0, step: 2, name: 'Row', reps: 12 },
    ];

    it("finds a step's rep sets, named by set and side in the order done", () => {
        expect(repSetsOfStep(sets, 1)).toEqual({
            indexes: [1, 2, 3, 4],
            amounts: [{ reps: 10, weight: 20 }, { reps: 10, weight: 20 }, { reps: 8 }, { reps: 9 }],
            names: ['Set 1, left', 'Set 1, right', 'Set 2, left', 'Set 2, right'],
        });
        expect(repSetsOfStep(sets, 2).names).toEqual(['Set 1']);
        // Timed sets ran as set
        expect(repSetsOfStep(sets, 0).indexes).toEqual([]);
    });

    it('makes only the changes that change something, taking a weight off too', () => {
        const changes = setChanges(
            sets,
            [1, 2, 3, 4],
            [{ reps: 10, weight: 20 }, { reps: 10 }, { reps: 8 }, { reps: 10 }]
        );

        expect(changes).toEqual([
            { index: 2, reps: 10 },
            { index: 4, reps: 10 },
        ]);
        expect(withSetChanges(sets, changes)).toEqual([
            sets[0],
            sets[1],
            lunge('right', 10),
            sets[3],
            lunge('right', 10),
            sets[5],
        ]);
    });
});

describe('a pair of exercises (BLD-19)', () => {
    const pair: LoggedSet = {
        round: 0,
        step: 3,
        set: 1,
        side: 'left',
        name: 'Plank pull-through',
        reps: 10,
        weight: 16,
        exerciseId: 'builtin:plank-pull-through',
        then: { name: 'Push-up', exerciseId: 'builtin:push-up' },
    };

    it('makes each pair two sets, one for each exercise, and leaves the rest', () => {
        const plank: LoggedSet = { round: 0, step: 0, name: 'Plank', seconds: 30 };

        expect(perExercise([plank, pair])).toEqual([
            plank,
            pair,
            {
                round: 0,
                step: 3,
                set: 1,
                side: 'left',
                name: 'Push-up',
                reps: 10,
                weight: 16,
                exerciseId: 'builtin:push-up',
            },
        ]);
    });

    it('reads a saved pair, and not a broken one or one on a timed set', () => {
        expect(isLoggedSet(pair)).toBe(true);
        expect(isLoggedSet({ ...pair, then: { name: '' } })).toBe(false);
        expect(isLoggedSet({ ...pair, then: 'Push-up' })).toBe(false);
        expect(
            isLoggedSet({ round: 0, step: 0, name: 'Plank', seconds: 30, then: { name: 'Hop' } })
        ).toBe(false);
    });
});
