/**
 * The built-in exercises worked one side at a time: a lunge, a one-arm row or press, a
 * devil's halo. Done as a step with Each side on (BLD-10), its reps are for each side; with it
 * off, they're both sides' together, the sides taking turns rep by rep, so they're done in even
 * numbers. A list of its own, as the stretches are, as the summary needs it and the exercises
 * aren't in the first download. Exercises of your own aren't in it.
 */
export const ONE_SIDED_EXERCISES: ReadonlySet<string> = new Set([
    // Legs
    'builtin:dumbbell-lunge',
    'builtin:walking-lunge',
    'builtin:reverse-lunge',
    'builtin:kettlebell-lunge',
    'builtin:kettlebell-reverse-lunge',
    'builtin:bulgarian-split-squat',
    'builtin:step-up',
    'builtin:single-leg-romanian-deadlift',
    'builtin:kettlebell-pistol-squat',
    'builtin:band-lateral-walk',
    // One arm
    'builtin:dumbbell-row',
    'builtin:chainsaw-row',
    'builtin:half-kneeling-kettlebell-row',
    'builtin:kettlebell-ballistic-row',
    'builtin:half-kneeling-kettlebell-press',
    'builtin:kettlebell-press',
    'builtin:kettlebell-floor-press',
    'builtin:kettlebell-thruster',
    'builtin:kettlebell-clean-and-press',
    'builtin:kettlebell-clean-and-thruster',
    'builtin:kettlebell-snatch',
    'builtin:turkish-get-up',
    // Side to side
    'builtin:devils-halo',
    'builtin:kettlebell-around-the-world-dead-stop',
    'builtin:kettlebell-wood-chop',
    'builtin:pallof-press',
    'builtin:dead-bug',
    'builtin:bicycle-crunch',
    'builtin:russian-twist',
]);

/** Whether an exercise is worked one side at a time. */
export function isOneSided(exerciseId: string | undefined): boolean {
    return exerciseId !== undefined && ONE_SIDED_EXERCISES.has(exerciseId);
}

/** A rep step, as far as which side it's done on goes: Create's form holds one this way too. */
export interface SidedStep {
    eachSide?: boolean;
    exerciseId?: string;
    then?: { exerciseId?: string };
}

/**
 * Whether a rep step's reps go in twos: an exercise worked one side at a time, counting both
 * sides together (Each side off), so each side does as many as the other.
 */
export function repsInTwos(step: SidedStep): boolean {
    // A pair (BLD-19) counts as one-sided if either of its two is
    const ids = [step.exerciseId, step.then?.exerciseId];
    return !step.eachSide && ids.some((id) => isOneSided(id));
}

/**
 * How many reps a rep step goes up by next time (PRG-10, PRG-14): 2 for a step whose reps go in
 * twos, so each side gets one more and it stays even; otherwise 1, which for a step done each
 * side is 1 more on each.
 */
export function repIncrease(step: SidedStep): number {
    return repsInTwos(step) ? 2 : 1;
}

/**
 * The reps a wheel offers: only the even ones where they go in twos, except any odd number
 * already set (`kept`), so opening a workout saved with one doesn't change it.
 */
export function evenReps<T extends { value: number }>(
    options: readonly T[],
    kept: readonly number[]
): T[] {
    return options.filter((option) => option.value % 2 === 0 || kept.includes(option.value));
}
