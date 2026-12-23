import { BUILT_IN_MOVEMENTS, Movement } from './built-in-exercise-movements';
import { isStretch } from './built-in-stretches';
import { Exercise, isBuiltIn, MuscleGroup } from './exercise';
import { allSteps, stepExerciseIds, Workout } from './workout';

/** Pushing a weight (or yourself) away, or pulling it in: how upper-body training is split. */
export type PushPull = 'push' | 'pull';

export const PUSH_PULL_CHOICES: readonly { value: PushPull; label: string }[] = [
    { value: 'push', label: 'Push' },
    { value: 'pull', label: 'Pull' },
];

/**
 * The movements that are a push or a pull, as a push day and a pull day have them. Legs, core,
 * cardio, carries and hangs are neither, and so are moves of several parts (a clean and press).
 */
const MOVEMENT_PUSH_PULL: Partial<Record<Movement, PushPull>> = {
    'horizontal push': 'push',
    'vertical push': 'push',
    dip: 'push',
    'chest fly': 'push',
    'lateral raise': 'push',
    'triceps extension': 'push',
    'horizontal pull': 'pull',
    'vertical pull': 'pull',
    'rear delt': 'pull',
    curl: 'pull',
    shrug: 'pull',
};

const PUSH_MUSCLES: readonly MuscleGroup[] = ['chest', 'triceps'];
const PULL_MUSCLES: readonly MuscleGroup[] = ['upper-back', 'biceps', 'traps'];
const LEG_MUSCLES: readonly MuscleGroup[] = [
    'glutes',
    'abductors',
    'adductors',
    'quads',
    'hamstrings',
    'calves',
];

/**
 * Whether an exercise is a push, a pull or neither (null): a built-in one by its movement, and
 * one of your own, which has none, by its main muscles.
 */
export function pushOrPull(exercise: Exercise): PushPull | null {
    return isBuiltIn(exercise)
        ? (MOVEMENT_PUSH_PULL[BUILT_IN_MOVEMENTS[exercise.id]] ?? null)
        : byMuscles(exercise.mainMuscles);
}

/**
 * Chest and triceps push; upper back, biceps and traps pull; shoulders help with both, so they
 * push unless a pulling muscle's there too. Neither with both sides or any legs in it, or with
 * none of these.
 */
function byMuscles(main: readonly MuscleGroup[]): PushPull | null {
    const any = (muscles: readonly MuscleGroup[]) => main.some((m) => muscles.includes(m));
    const pushes = any(PUSH_MUSCLES);
    const pulls = any(PULL_MUSCLES);
    if (any(LEG_MUSCLES) || (pushes && pulls)) {
        return null;
    }
    if (pulls) {
        return 'pull';
    }
    return pushes || main.includes('shoulders') ? 'push' : null;
}

/**
 * Whether a workout is mostly what's picked: at least half its exercises are, with at most half
 * as many of the other side, so a push day with a curl in it is push, and an upper-body day of
 * four pushes and three pulls is neither alone, but is found with both picked. Each exercise
 * counts once, however many sets it has; stretches, and steps linked to no exercise, don't.
 */
export function isMostly(
    picked: readonly PushPull[],
    workout: Pick<Workout, 'blocks'>,
    byId: (id: string) => Exercise | undefined
): boolean {
    const sides = [...new Set(allSteps(workout).flatMap(stepExerciseIds))]
        .filter((id) => !isStretch(id))
        .flatMap((id) => byId(id) ?? [])
        .map(pushOrPull);
    const of = sides.filter((side) => side !== null && picked.includes(side)).length;
    const other = sides.filter((side) => side !== null && !picked.includes(side)).length;
    return of > 0 && of * 2 >= sides.length && other * 2 <= of;
}
