import { isStretch } from '../models/built-in-stretches';
import { canDoWith, Equipment, Exercise, MuscleGroup } from '../models/exercise';
import { ExerciseMatch, searchExercises } from '../models/exercise-links';
import { homeKit, isAtPlace, Place } from '../models/place';
import { pushOrPull, PushPull } from '../models/push-pull';
import { WorkoutKind } from '../models/workout-kind';

/** What the Exercises list (EXR-6) and Browse in Create (BLD-16) are cut down by. */
export interface ExerciseFilters {
    /** What's typed in the search box. */
    query: string;
    /** All, only stretches, or all but them. */
    kind: WorkoutKind;
    /** Done at home, or only with a gym's kit; null for both. */
    place: Place | null;
    /** Pushes, pulls or both; empty for all, those that are neither too. */
    pushPull: readonly PushPull[];
    /** Main muscles to show, any of; empty for all. */
    muscles: readonly MuscleGroup[];
    /** Only what I have: just those doable with `myEquipment`. */
    onlyMine: boolean;
    myEquipment: readonly Equipment[];
    /** You train only at home, so anything in `myEquipment` is there, a rack included. */
    trainsAtHome: boolean;
}

/**
 * The exercises that pass `filters`: best match first while searching (as the picker finds
 * them, with the other name each was found by), otherwise A to Z.
 */
export function filterExercises(
    exercises: readonly Exercise[],
    filters: ExerciseFilters
): ExerciseMatch[] {
    const { kind, place, pushPull, muscles, onlyMine, myEquipment } = filters;
    const atHome = homeKit(filters.trainsAtHome, myEquipment);
    const typed = filters.query.trim();
    const matches: ExerciseMatch[] = typed
        ? searchExercises(typed, exercises, Infinity)
        : [...exercises]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((exercise) => ({ exercise }));
    return matches.filter(
        ({ exercise }) =>
            (kind === 'all' || isStretch(exercise.id) === (kind === 'stretches')) &&
            (place === null || isAtPlace(exercise, place, atHome)) &&
            (pushPull.length === 0 || pushPull.some((side) => side === pushOrPull(exercise))) &&
            (muscles.length === 0 || muscles.some((m) => exercise.mainMuscles.includes(m))) &&
            (!onlyMine || canDoWith(exercise, myEquipment))
    );
}
