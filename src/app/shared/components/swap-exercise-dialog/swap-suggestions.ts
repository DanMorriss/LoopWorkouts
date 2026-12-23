import { BUILT_IN_MOVEMENTS } from '../../../models/built-in-exercise-movements';
import { isStretch } from '../../../models/built-in-stretches';
import {
    canDoWith,
    Equipment,
    Exercise,
    isBuiltIn,
    MeasuredBy,
    MUSCLE_LABELS,
    MuscleGroup,
} from '../../../models/exercise';
import { startingWeight } from '../../../models/starting-weights';

/** How many suggestions to offer: enough to find one free, few enough to read between sets. */
export const SUGGESTIONS = 5;
/**
 * What moving the same way counts for: more than a main muscle in common, so a squat comes
 * before a burpee for a front squat, though both work the quads.
 */
const SAME_MOVEMENT = 4;
/** What one with no weight, in place of one that's lifted, counts against it. */
const NO_WEIGHT = 5;
/** What one lifted much lighter counts against it, e.g. a goblet squat for a back squat. */
const LIGHTER = 4;
/** What being in the workout already counts against one: something new comes first. */
const IN_WORKOUT = 8;

/** What else ranks the suggestions. */
export interface SwapContext {
    /** The exercises you've done before. */
    done?: readonly string[];
    /** Those in the workout already. */
    inWorkout?: readonly string[];
    /** How many to give. */
    limit?: number;
}

/**
 * Exercises to do instead of `current` (RUN-11), closest first: measured the same way, sharing
 * a main muscle or moving the same way (see BUILT_IN_MOVEMENTS), and doable with `myEquipment`
 * (any, if none is picked yet). Ranked by moving the same way, then by how closely their main
 * muscles match `current`'s, each extra or missing one counting against it (so a whole-body
 * move doesn't come top for a chest one), with a little for supporting muscles in common; and
 * a little more for needing none of `current`'s equipment, as that's likely what's taken.
 * One that's lifted comes before one that isn't, for one that is, and those lifted about as heavy
 * first, by their starting weights (PRG-18); then a little for having done it before, and those
 * in the workout already after the rest.
 * Then by name. An exercise of your own has no movement, so it's by muscles alone. A stretch
 * is only offered for a stretch, and only a stretch for one: a cobra stretch shares the abs
 * with a plank, but isn't something to do instead of one.
 */
export function swapSuggestions(
    current: Exercise,
    measuredBy: MeasuredBy,
    exercises: readonly Exercise[],
    myEquipment: readonly Equipment[],
    { done = [], inWorkout = [], limit = SUGGESTIONS }: SwapContext = {}
): Exercise[] {
    const main = new Set(current.mainMuscles);
    const supporting = new Set(current.supportingMuscles);
    const movement = BUILT_IN_MOVEMENTS[current.id];
    const sameMovement = (exercise: Exercise) =>
        movement !== undefined && BUILT_IN_MOVEMENTS[exercise.id] === movement;
    const stretching = isStretch(current.id);
    const kit = new Set<Equipment>(current.equipment.flat().filter((piece) => piece !== 'none'));
    const count = (muscles: readonly MuscleGroup[], of: Set<MuscleGroup>) =>
        muscles.filter((muscle) => of.has(muscle)).length;
    const freeOfKit = (exercise: Exercise) =>
        exercise.equipment.flat().every((piece) => !kit.has(piece));
    const lift = startingLoad(current);
    const lighter = (exercise: Exercise) => {
        const weight = startingLoad(exercise);
        return lift === undefined
            ? 0
            : weight === undefined
              ? NO_WEIGHT
              : weight < lift / 2
                ? LIGHTER
                : 0;
    };
    const score = (exercise: Exercise) => {
        const shared = count(exercise.mainMuscles, main);
        return (
            3 * shared -
            1.5 * (exercise.mainMuscles.length - shared) -
            (main.size - shared) +
            0.5 * count(exercise.supportingMuscles, supporting) +
            (freeOfKit(exercise) ? 1 : 0) -
            lighter(exercise) +
            (done.includes(exercise.id) ? 0.75 : 0) -
            (inWorkout.includes(exercise.id) ? IN_WORKOUT : 0) +
            (sameMovement(exercise) ? SAME_MOVEMENT : 0)
        );
    };
    return exercises
        .filter(
            (exercise) =>
                exercise.id !== current.id &&
                exercise.measuredBy === measuredBy &&
                isStretch(exercise.id) === stretching &&
                (count(exercise.mainMuscles, main) > 0 || sameMovement(exercise)) &&
                (myEquipment.length === 0 || canDoWith(exercise, myEquipment))
        )
        .map((exercise) => ({ exercise, score: score(exercise) }))
        .sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name))
        .slice(0, limit)
        .map(({ exercise }) => exercise);
}

/** What an exercise is lifted at to start with, in kg: both dumbbells, whose weight is each one's. */
function startingLoad({ id, equipment }: Exercise): number | undefined {
    const weight = startingWeight(id, 'kg');
    return weight !== undefined && equipment.includes('dumbbells') ? 2 * weight : weight;
}

/**
 * How close `exercise` is to `current`, by their main muscles: "Same muscles", "Mostly the
 * same: also triceps", "Mostly the same: not glutes", or for less than half in common, "Some of
 * the same: quads"; with ", no weight" for one that isn't lifted in place of one that is.
 */
export function closeness(current: Exercise, exercise: Exercise): string {
    const names = (muscles: readonly MuscleGroup[]) =>
        muscles.map((muscle) => MUSCLE_LABELS[muscle].toLowerCase()).join(', ');
    const shared = exercise.mainMuscles.filter((muscle) => current.mainMuscles.includes(muscle));
    const extra = exercise.mainMuscles.filter((muscle) => !shared.includes(muscle));
    const missing = current.mainMuscles.filter((muscle) => !shared.includes(muscle));
    const noWeight =
        startingWeight(current.id, 'kg') !== undefined &&
        startingWeight(exercise.id, 'kg') === undefined &&
        isBuiltIn(exercise)
            ? ', no weight'
            : '';
    if (extra.length + missing.length === 0) {
        return `Same muscles${noWeight}`;
    }
    if (shared.length === 0) {
        return `Moves the same way: ${names(exercise.mainMuscles)}${noWeight}`;
    }
    if (shared.length < extra.length + missing.length) {
        return `Some of the same: ${names(shared)}${noWeight}`;
    }
    return `Mostly the same: ${extra.length ? `also ${names(extra)}` : `not ${names(missing)}`}${noWeight}`;
}
