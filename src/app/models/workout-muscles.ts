import { Exercise, MUSCLE_LABELS, MuscleGroup } from './exercise';
import { LoggedSet, perExercise } from './history';
import { allSteps, stepExerciseIds, Workout } from './workout';

/** Every muscle group, in the order the app lists them. */
export const ALL_MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleGroup[];

/** How many of a workout's main muscles its card names, before "+2 more". */
const MUSCLES_ON_A_CARD = 4;

/** Main muscles as a card names them (`mostWorked`): the first few, and how many more. */
export function musclesOnACard(main: readonly MuscleGroup[]): { shown: string[]; more: number } {
    return {
        shown: main.slice(0, MUSCLES_ON_A_CARD).map((muscle) => MUSCLE_LABELS[muscle]),
        more: Math.max(0, main.length - MUSCLES_ON_A_CARD),
    };
}

/** Which muscles some workouts work: main ones, and the ones they only ever support. */
export interface MusclesWorked {
    main: MuscleGroup[];
    /**
     * The main ones again, those most of the exercises work first (in the app's order on a
     * tie), for a card that names only the first few, so a leg day leads with its legs.
     */
    mostWorked: MuscleGroup[];
    /** Supporting in some exercise, and main in none. */
    supporting: MuscleGroup[];
    /** Whether any step is linked to an exercise, so there's anything to go on. */
    hasExercises: boolean;
}

/**
 * The muscles the workouts' exercises work, from the steps linked to an exercise (an unnamed
 * step, or one whose exercise has gone, works nothing that's known). In the app's order.
 */
export function musclesWorked(
    workouts: readonly Pick<Workout, 'blocks'>[],
    byId: (id: string) => Exercise | undefined
): MusclesWorked {
    return musclesOf(
        workouts.flatMap((workout) =>
            // A pair's two (BLD-19), each its own
            allSteps(workout).flatMap((step) => stepExerciseIds(step).map((id) => byId(id)))
        )
    );
}

/**
 * The muscles some logged sets worked, e.g. one workout's on its summary, as `musclesWorked()`
 * has them: a set with no exercise, or of one that's gone, works nothing that's known.
 */
export function musclesInSets(
    sets: readonly LoggedSet[],
    byId: (id: string) => Exercise | undefined
): MusclesWorked {
    return musclesOf(
        perExercise(sets).map((set) => (set.exerciseId ? byId(set.exerciseId) : undefined))
    );
}

function musclesOf(exercises: readonly (Exercise | undefined)[]): MusclesWorked {
    const main = new Map<MuscleGroup, number>();
    const supporting = new Set<MuscleGroup>();
    let hasExercises = false;
    for (const exercise of exercises) {
        if (!exercise) {
            continue;
        }
        hasExercises = true;
        exercise.mainMuscles.forEach((muscle) => main.set(muscle, (main.get(muscle) ?? 0) + 1));
        exercise.supportingMuscles.forEach((muscle) => supporting.add(muscle));
    }
    return {
        main: ALL_MUSCLES.filter((muscle) => main.has(muscle)),
        mostWorked: [...main.keys()].sort(
            (a, b) => main.get(b)! - main.get(a)! || ALL_MUSCLES.indexOf(a) - ALL_MUSCLES.indexOf(b)
        ),
        supporting: ALL_MUSCLES.filter((muscle) => supporting.has(muscle) && !main.has(muscle)),
        hasExercises,
    };
}

/** The muscle groups none of the workouts work, even as a supporting muscle. */
export function musclesMissed(worked: MusclesWorked): MuscleGroup[] {
    return ALL_MUSCLES.filter(
        (muscle) => !worked.main.includes(muscle) && !worked.supporting.includes(muscle)
    );
}
