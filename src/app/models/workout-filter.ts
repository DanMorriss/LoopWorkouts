import { isActiveRest } from './active-rest';
import { workoutEquipment } from './built-in-workouts';
import {
    canDoWith,
    Equipment,
    EQUIPMENT_CHOICES,
    Exercise,
    GYM_EQUIPMENT,
    MuscleGroup,
} from './exercise';
import { isMostly, PushPull } from './push-pull';
import { allSteps, stepExercises, Workout } from './workout';
import { WorkoutKind } from './workout-kind';
import { WorkoutLength, workoutLength } from './workout-length';
import { musclesWorked } from './workout-muscles';

/** A workout of your own or a ready-made one (with its description): what it's filtered on. */
type Filterable = Pick<Workout, 'id' | 'title' | 'blocks'> & { description?: string };

/** Where a workout can be done: with what people have at home, or only with a gym's kit. */
export type WorkoutPlace = 'home' | 'gym';

export const WORKOUT_PLACE_CHOICES: readonly { value: WorkoutPlace; label: string }[] = [
    { value: 'home', label: 'At home' },
    { value: 'gym', label: 'Gym' },
];

/** What people can have at home: everything but a gym's kit. */
const HOME_KIT = EQUIPMENT_CHOICES.filter((piece) => !GYM_EQUIPMENT.includes(piece));

/** What the Workouts page is cut down by. */
export interface WorkoutFilters {
    kind: WorkoutKind;
    /** What's typed in the search box: found in the title, description or an exercise's name. */
    query: string;
    /** Only favourites (`isFavourite`). */
    favourites: boolean;
    /** At home or at a gym; null for both. */
    place: WorkoutPlace | null;
    /** How long it takes, any of; empty for all. */
    lengths: readonly WorkoutLength[];
    /** Mostly pushes, pulls, or the two together (`isMostly()`); empty for all. */
    pushPull: readonly PushPull[];
    /** Main muscles, any of; empty for all. */
    muscles: readonly MuscleGroup[];
    /** Only what I have: just those doable with `myEquipment`. */
    onlyMine: boolean;
    myEquipment: readonly Equipment[];
    /** You train only at home, so anything in `myEquipment` is there, a rack included. */
    trainsAtHome: boolean;
}

/** What a workout's filtered on besides itself. */
interface FilterLookups<T> {
    byId: (id: string) => Exercise | undefined;
    isFavourite: (id: string) => boolean;
    /** The minutes its card shows, or null for one that runs until stopped. */
    minutesOf: (workout: T) => number | null;
}

/**
 * The workouts that pass `filters`, yours or ready-made ones, in the order given. A search finds
 * its words, in any case, in the title, a ready-made one's description, or a step's name or its
 * exercise's, so "squat" finds "Legs day" with Back squat in it, and "HIIT" finds Tabata. A
 * workout with no step linked to an exercise works no known muscle and needs nothing, so
 * muscles, push and pull hide it, and At home and Only what I have don't. One that runs until
 * stopped takes no time that's known, so any length hides it.
 */
export function filterWorkouts<T extends Filterable>(
    workouts: readonly T[],
    filters: WorkoutFilters,
    { byId, isFavourite, minutesOf }: FilterLookups<T>
): T[] {
    const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const homeKit = filters.trainsAtHome ? [...HOME_KIT, ...filters.myEquipment] : HOME_KIT;
    const isPlace = (workout: T) =>
        filters.place === null ||
        canDoWorkoutWith(workout, homeKit, byId) === (filters.place === 'home');
    const isLength = (workout: T) => {
        const minutes = minutesOf(workout);
        return minutes !== null && filters.lengths.includes(workoutLength(minutes));
    };
    return workouts.filter(
        (workout) =>
            isKind(workout, filters.kind) &&
            (!filters.favourites || isFavourite(workout.id)) &&
            (words.length === 0 || matches(workout, words, byId)) &&
            isPlace(workout) &&
            (filters.lengths.length === 0 || isLength(workout)) &&
            (filters.pushPull.length === 0 || isMostly(filters.pushPull, workout, byId)) &&
            (filters.muscles.length === 0 || worksAny(workout, filters.muscles, byId)) &&
            (!filters.onlyMine || canDoWorkoutWith(workout, filters.myEquipment, byId))
    );
}

/** Whether every exercise in a workout can be done with only `available` equipment. */
export function canDoWorkoutWith(
    workout: Pick<Workout, 'blocks'>,
    available: readonly Equipment[],
    byId: (id: string) => Exercise | undefined
): boolean {
    return canDoWith({ equipment: workoutEquipment(workout, byId) }, available);
}

function isKind(workout: Filterable, kind: WorkoutKind): boolean {
    return kind === 'all' || isActiveRest(workout) === (kind === 'stretches');
}

function matches(
    workout: Filterable,
    words: readonly string[],
    byId: (id: string) => Exercise | undefined
): boolean {
    // A pair's (BLD-19) second too
    const names = allSteps(workout).flatMap((step) =>
        stepExercises(step).flatMap((exercise) => [
            exercise.name,
            (exercise.exerciseId && byId(exercise.exerciseId)?.name) || '',
        ])
    );
    const text = [workout.title, workout.description ?? '', ...names].join('\n').toLowerCase();
    return words.every((word) => text.includes(word));
}

function worksAny(
    workout: Filterable,
    muscles: readonly MuscleGroup[],
    byId: (id: string) => Exercise | undefined
): boolean {
    const { main } = musclesWorked([workout], byId);
    return muscles.some((muscle) => main.includes(muscle));
}
