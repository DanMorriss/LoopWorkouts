import { RepStep } from './workout';

/**
 * The built-in exercises done side to side, a rep each way, so they're done in even numbers to
 * work both sides the same: a devil's halo, one way then back. A list of its own, as the
 * stretches are, as the summary needs it and the exercises aren't in the first download.
 */
const ALTERNATING_EXERCISES: ReadonlySet<string> = new Set([
    'builtin:kettlebell-ballistic-row',
    'builtin:devils-halo',
    'builtin:kettlebell-around-the-world-dead-stop',
]);

/** Whether an exercise is done side to side, a rep each way. */
export function isAlternating(exerciseId: string | undefined): boolean {
    return exerciseId !== undefined && ALTERNATING_EXERCISES.has(exerciseId);
}

/**
 * How many reps a rep step goes up by next time (PRG-10, PRG-14): 2 for one done each side or
 * side to side, so both sides keep getting the same; otherwise 1.
 */
export function repIncrease(step: Pick<RepStep, 'eachSide' | 'exerciseId'>): number {
    return step.eachSide || isAlternating(step.exerciseId) ? 2 : 1;
}
