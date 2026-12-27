import { makeWorkout, reps, work } from '../shared/testing/make-workout';
import { BUILT_IN_EXERCISES } from './built-in-exercises';
import { BUILT_IN_WORKOUTS } from './built-in-workouts';
import { Exercise, MuscleGroup, OwnExercise } from './exercise';
import { isMostly, pushOrPull, PushPull } from './push-pull';
import { Workout } from './workout';

const builtIn = (id: string) => BUILT_IN_EXERCISES.find((e) => e.id === `builtin:${id}`)!;

function own(...mainMuscles: MuscleGroup[]): OwnExercise {
    return {
        id: `own-${mainMuscles.join('-')}`,
        updatedAt: 1,
        name: 'Mine',
        otherNames: [],
        equipment: [],
        measuredBy: 'reps',
        effort: 'moderate',
        oneSided: false,
        mainMuscles,
        supportingMuscles: [],
        description: '',
        steps: [],
        tips: [],
    };
}

describe('pushOrPull', () => {
    it.each<[PushPull | null, string[]]>([
        ['push', ['bench-press', 'overhead-press', 'dip', 'dumbbell-fly', 'lateral-raise']],
        ['push', ['triceps-pushdown', 'push-up']],
        ['pull', ['barbell-row', 'pull-up', 'face-pull', 'dumbbell-curl', 'shrug']],
        [null, ['back-squat', 'deadlift', 'plank', 'burpee', 'farmers-carry']],
        // Several moves in one, both or neither; and stretches
        [null, ['kettlebell-clean-and-press', 'turkish-get-up', 'doorway-chest-stretch']],
    ])('is %s for the built-in %j', (side, ids) => {
        expect(ids.map((id) => pushOrPull(builtIn(id)))).toEqual(ids.map(() => side));
    });

    it.each<[PushPull | null, MuscleGroup[]]>([
        ['push', ['chest', 'triceps', 'abs']],
        ['push', ['shoulders']],
        ['pull', ['biceps', 'forearms']],
        ['pull', ['shoulders', 'upper-back']],
        [null, ['chest', 'upper-back']],
        [null, ['shoulders', 'quads']],
        [null, ['abs']],
        [null, []],
    ])('is %s for one of your own that mainly works %j', (side, muscles) => {
        expect(pushOrPull(own(...muscles))).toBe(side);
    });
});

describe('isMostly', () => {
    const exercises: Exercise[] = [...BUILT_IN_EXERCISES, own()];
    const byId = (id: string) => exercises.find((exercise) => exercise.id === id);
    const of = (...ids: string[]) =>
        makeWorkout({
            steps: ids.map((id) => ({ ...reps(10), exerciseId: `builtin:${id}` })),
        });
    const sides = (workout: Workout) =>
        (['push', 'pull'] as const).filter((side) => isMostly([side], workout, byId));

    it('goes by what at least half its exercises are, few of them the other side', () => {
        expect(sides(of('bench-press', 'dip', 'dumbbell-curl'))).toEqual(['push']);
        expect(sides(of('pull-up', 'plank'))).toEqual(['pull']);
        expect(sides(of('push-up', 'bodyweight-squat', 'plank'))).toEqual([]);
        expect(sides(of('back-squat'))).toEqual([]);
    });

    it('is neither with both sides worked alike, but found with both picked', () => {
        const upper = of('bench-press', 'overhead-press', 'pull-up', 'barbell-row');
        expect(sides(upper)).toEqual([]);
        expect(isMostly(['push', 'pull'], upper, byId)).toBe(true);
        expect(isMostly(['push', 'pull'], of('back-squat', 'plank', 'dip'), byId)).toBe(false);
    });

    it('counts each exercise once, and no stretches', () => {
        expect(sides(of('bench-press', 'back-squat', 'back-squat', 'back-squat'))).toEqual([
            'push',
        ]);
        expect(
            sides(of('cat-cow', 'childs-pose', 'thread-the-needle', 'pull-up', 'plank'))
        ).toEqual(['pull']);
    });

    it('is neither for steps linked to no exercise, or to one that has gone', () => {
        const gone = makeWorkout({ steps: [{ ...reps(10), exerciseId: 'gone' }, work(30)] });
        expect(isMostly(['push', 'pull'], gone, byId)).toBe(false);
    });

    it('has the ready-made workouts as their names do', () => {
        const titles = (...picked: PushPull[]) =>
            BUILT_IN_WORKOUTS.filter((workout) => isMostly(picked, workout, byId)).map(
                (workout) => workout.title
            );
        expect(titles('push')).toEqual(['Kettlebell push', 'Gym push', 'Push-up pyramid']);
        expect(titles('pull')).toEqual([
            'Kettlebell upper and core',
            'Kettlebell pull',
            'Gym pull',
        ]);
        expect(titles('push', 'pull')).toEqual(
            expect.arrayContaining(['Gym push', 'Gym pull', 'Dumbbell upper'])
        );
    });
});
