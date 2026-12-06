import { Exercise, exerciseKey, MeasuredBy, OwnExercise } from './exercise';
import { HistoryEntry, isTimedSet, LoggedSet, perExercise } from './history';
import { allSteps, Step, stepExercises, Workout } from './workout';

/** Finds an exercise by name, or makes one of your own, for linking steps and sets to. */
export interface ExerciseFinder {
    find(name: string): Exercise | undefined;
    byId(id: string): Exercise | undefined;
    /** Makes and keeps a new exercise of your own, so the next find() finds it. */
    create(name: string, measuredBy: MeasuredBy): Exercise;
}

/**
 * The exercise a name means, if any: a built-in one by its name or other names, else one of
 * your own by its name, matched as `exerciseKey()` does.
 */
export function findByName(name: string, exercises: readonly Exercise[]): Exercise | undefined {
    const key = exerciseKey(name);
    if (key === '') {
        return undefined;
    }
    return exercises.find((exercise) =>
        [exercise.name, ...exercise.otherNames].some((other) => exerciseKey(other) === key)
    );
}

/**
 * Which of another copy's exercises of your own are here already under another id, as an
 * exercise typed on two devices is: each id there, mapped to the id of the exercise here with
 * the same name (matched as `findByName()` does). One here by its own id, or deleted here,
 * isn't matched, so it merges as usual.
 */
export function sameExercisesHere(
    there: readonly OwnExercise[],
    here: readonly Exercise[],
    deletedHere: (id: string) => boolean
): Map<string, string> {
    const ids = new Map<string, string>();
    for (const exercise of there) {
        if (deletedHere(exercise.id) || here.some((e) => e.id === exercise.id)) {
            continue;
        }
        const same = findByName(exercise.name, here);
        if (same) {
            ids.set(exercise.id, same.id);
        }
    }
    return ids;
}

/** An exercise found by a search, and the other name it was found by, if not its own name. */
export interface ExerciseMatch {
    exercise: Exercise;
    otherName?: string;
}

/**
 * The exercises a search finds, best first, for the picker in setup (EXR-2): each name and
 * other name is matched as `exerciseKey()` does, the same name first, then those starting
 * with what's typed, then those with a word starting with it, then any containing it. An
 * exercise's own name beats its other names; otherwise they're in alphabetical order.
 */
export function searchExercises(
    query: string,
    exercises: readonly Exercise[],
    limit = 8
): ExerciseMatch[] {
    const key = exerciseKey(query);
    if (key === '') {
        return [];
    }
    const rank = (name: string): number | null => {
        const text = name.trim().replace(/\s+/g, ' ').toLowerCase();
        if (exerciseKey(name) === key) {
            return 0;
        }
        if (text.startsWith(key)) {
            return 1;
        }
        if (text.split(/[\s-]/).some((word) => word.startsWith(key))) {
            return 2;
        }
        return text.includes(key) ? 3 : null;
    };
    const found: { match: ExerciseMatch; rank: number }[] = [];
    for (const exercise of exercises) {
        let best: { match: ExerciseMatch; rank: number } | null = null;
        const ownRank = rank(exercise.name);
        if (ownRank !== null) {
            best = { match: { exercise }, rank: ownRank };
        }
        for (const otherName of exercise.otherNames) {
            const otherRank = rank(otherName);
            // Half a step down, so a match on the exercise's own name comes first
            if (otherRank !== null && (best === null || otherRank + 0.5 < best.rank)) {
                best = { match: { exercise, otherName }, rank: otherRank + 0.5 };
            }
        }
        if (best) {
            found.push(best);
        }
    }
    found.sort(
        (a, b) => a.rank - b.rank || a.match.exercise.name.localeCompare(b.match.exercise.name)
    );
    return found.slice(0, limit).map(({ match }) => match);
}

/**
 * Links each named work step to an exercise (EXR-1, EXR-2, EXR-4). A step already linked,
 * e.g. by the picker in setup, keeps its exercise while that's still there; any other goes
 * by the exercise its name means, making one of your own where none does. Setup drops a
 * step's link when its name is typed over, so a renamed step links anew. Rest and unnamed
 * steps aren't exercises, and lose any link.
 */
export function linkSteps(steps: readonly Step[], exercises: ExerciseFinder): Step[] {
    return steps.map((step) => {
        const { exerciseId: linked, ...unlinked } = step;
        if (step.kind === 'rest' || step.name.trim() === '') {
            return unlinked;
        }
        const exercise = linkedTo(
            step.name,
            linked,
            step.kind === 'reps' ? 'reps' : 'timed',
            exercises
        );
        if (unlinked.kind !== 'reps' || !unlinked.then) {
            return { ...unlinked, exerciseId: exercise.id };
        }
        // Its pair's too (BLD-19), always counted in reps, as the step is
        const then = unlinked.then;
        const paired = linkedTo(then.name, then.exerciseId, 'reps', exercises);
        return {
            ...unlinked,
            exerciseId: exercise.id,
            then: { name: then.name, exerciseId: paired.id },
        };
    });
}

/** The exercise linked, if it's still there, else the one by its name, else a new one. */
function linkedTo(
    name: string,
    linked: string | undefined,
    measuredBy: MeasuredBy,
    exercises: ExerciseFinder
): Exercise {
    return (
        (linked === undefined ? undefined : exercises.byId(linked)) ??
        exercises.find(name) ??
        exercises.create(name, measuredBy)
    );
}

/**
 * Links logged sets with a name and no exercise yet, the same way, e.g. ones saved before
 * exercises existed. A set already linked keeps its exercise.
 */
export function linkSets(sets: readonly LoggedSet[], exercises: ExerciseFinder): LoggedSet[] {
    return sets.map((set) => {
        const linked =
            set.exerciseId !== undefined || set.name.trim() === ''
                ? set
                : {
                      ...set,
                      exerciseId: linkedTo(
                          set.name,
                          undefined,
                          isTimedSet(set) ? 'timed' : 'reps',
                          exercises
                      ).id,
                  };
        // A pair's second exercise (BLD-19), the same way
        if (isTimedSet(linked) || !linked.then || linked.then.exerciseId !== undefined) {
            return linked;
        }
        const then = linked.then;
        return {
            ...linked,
            then: { ...then, exerciseId: linkedTo(then.name, undefined, 'reps', exercises).id },
        };
    });
}

/** Where an exercise is used, which decides whether it can be deleted. */
export interface ExerciseUsage {
    /** Saved workouts with a step that's the exercise, and the one running if it has one. */
    workouts: Workout[];
    /** Whether any set in the history is of it. */
    inHistory: boolean;
}

export function exerciseUsage(
    exerciseId: string,
    workouts: readonly Workout[],
    history: readonly HistoryEntry[],
    active: Workout | null = null
): ExerciseUsage {
    const usesIt = (workout: Workout) =>
        allSteps(workout).some((step) =>
            stepExercises(step).some((exercise) => exercise.exerciseId === exerciseId)
        );
    const saved = workouts.filter(usesIt);
    const running = active && usesIt(active) && !saved.some((w) => w.id === active.id);
    return {
        workouts: running ? [...saved, active] : saved,
        inHistory: history.some((entry) =>
            perExercise(entry.sets ?? []).some((s) => s.exerciseId === exerciseId)
        ),
    };
}
