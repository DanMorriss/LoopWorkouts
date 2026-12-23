import { BUILT_IN_EXERCISES } from './built-in-exercises';
import { RepSet } from './history';
import { StartingFrom, startingWeight, withStartingWeights } from './starting-weights';
import { allSteps, RepStep, Step } from './workout';
import { makeWorkout } from '../shared/testing/make-workout';

/** Done with such kit, but not to lift it, so with no weight to start at. */
const NOT_LIFTED = [
    // Your body is the weight
    'builtin:back-extension',
    'builtin:inverted-row',
    // Your hands are on it
    'builtin:kettlebell-push-up',
    // As often a band, which has no weight
    'builtin:pallof-press',
];
const LIFTED = ['barbell', 'dumbbells', 'kettlebell', 'cable', 'machine'];

const step = (id: string, more: Partial<RepStep> = {}): RepStep => ({
    kind: 'reps',
    reps: 10,
    name: id,
    exerciseId: `builtin:${id}`,
    ...more,
});
const done = (id: string, weight?: number, set = 0): RepSet => ({
    round: set,
    step: 0,
    set,
    name: id,
    reps: 10,
    exerciseId: `builtin:${id}`,
    ...(weight === undefined ? {} : { weight }),
});

/** The steps' weights once started; `last` is the sets done last time. */
function weights(steps: Step[], last: RepSet[] = [], from: Partial<StartingFrom> = {}) {
    const started = withStartingWeights(makeWorkout({ steps }), {
        unit: 'kg',
        equipmentOf: (id) => BUILT_IN_EXERCISES.find((exercise) => exercise.id === id),
        lastSets: (id) => last.filter((set) => set.exerciseId === id),
        myKettlebell: null,
        ...from,
    });
    return allSteps(started).map((to) => (to.kind === 'reps' ? to.weight : null));
}

describe('startingWeight', () => {
    // A new exercise needs one, or to be said not to
    it.each(
        BUILT_IN_EXERCISES.filter(
            ({ equipment, measuredBy }) =>
                measuredBy === 'reps' && equipment.flat().some((need) => LIFTED.includes(need))
        ).map(({ id }) => id)
    )('has one for %s, or it is not lifted', (id) => {
        expect(startingWeight(id, 'kg') !== undefined).toBe(!NOT_LIFTED.includes(id));
    });

    it.each(
        BUILT_IN_EXERCISES.filter(
            ({ equipment, measuredBy }) =>
                measuredBy === 'timed' || !equipment.flat().some((need) => LIFTED.includes(need))
        ).map(({ id }) => id)
    )('has none for %s', (id) => {
        expect(startingWeight(id, 'kg')).toBeUndefined();
    });

    it('is a weight there is in lb', () => {
        expect(startingWeight('builtin:back-squat', 'lb')).toBeCloseTo(20.412, 3); // 45 lb
        expect(startingWeight('builtin:dumbbell-curl', 'lb')).toBeCloseTo(9.072, 3); // 20 lb
    });
});

describe('withStartingWeights', () => {
    it("starts each exercise at its own weight, and leaves alone what isn't lifted", () => {
        expect(
            weights([
                step('dumbbell-curl'),
                step('back-squat'),
                step('pull-up'),
                { kind: 'rest', seconds: 60, name: '' },
                { kind: 'reps', reps: 10, name: 'My own' },
            ])
        ).toEqual([8, 20, undefined, null, undefined]);
    });

    it("starts at last time's weight, done in any workout, unless that had none", () => {
        expect(weights([step('back-squat')], [done('back-squat', 60)])).toEqual([60]);
        expect(weights([step('back-squat')], [done('back-squat')])).toEqual([20]);
    });

    it('keeps a weight already set, on the step or any of its sets', () => {
        const sets = [{ reps: 10 }, { reps: 8, weight: 50 }];
        expect(weights([step('back-squat', { weight: 70 })])).toEqual([70]);
        expect(weights([step('back-squat', { sets })])).toEqual([undefined]);
    });

    it("gives each set of a step whose sets vary its own set's weight last time", () => {
        const started = withStartingWeights(
            makeWorkout({ steps: [step('back-squat', { sets: [{ reps: 10 }, { reps: 8 }] })] }),
            {
                unit: 'kg',
                equipmentOf: () => undefined,
                lastSets: () => [done('back-squat', 50), done('back-squat', 60, 1)],
                myKettlebell: null,
            }
        );
        expect(allSteps(started)[0]).toMatchObject({
            weight: 50,
            sets: [
                { reps: 10, weight: 50 },
                { reps: 8, weight: 60 },
            ],
        });
    });

    it('gives a pair the lighter of its two', () => {
        const then = { name: 'Overhead press', exerciseId: 'builtin:dumbbell-shoulder-press' };
        expect(weights([step('dumbbell-curl', { then })])).toEqual([6]);
    });

    describe('a kettlebell workout, done with one kettlebell', () => {
        const steps = [step('kettlebell-swing'), step('goblet-squat'), step('push-up')];

        it('starts at the lightest of its weights', () => {
            expect(weights(steps)).toEqual([8, 8, undefined]);
        });

        it('starts at yours', () => {
            expect(weights(steps, [], { myKettlebell: 16 })).toEqual([16, 16, undefined]);
        });

        it("starts at the workout's own", () => {
            expect(weights([steps[0], step('goblet-squat', { weight: 24 })])).toEqual([24, 24]);
        });
    });
});
