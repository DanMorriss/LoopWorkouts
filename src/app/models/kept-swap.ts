import { StepAmounts } from './ready-made-change';
import { swappedStep } from './step-swap';
import { allSteps, Step, withSteps, Workout } from './workout';

/**
 * An exercise of a ready-made workout swapped for another for good (LIB-14), until it's put
 * back: kept with your reps and weights on it.
 */
export interface KeptSwap {
    /** The step's place in `allSteps()`. */
    step: number;
    /** True for a pair's second exercise (BLD-19); missing for the step's own. */
    then?: true;
    /** The exercise it came with: the swap is only used while it still does. */
    exerciseId: string;
    /** What it's swapped for, with its name in case it's one of your own since deleted. */
    to: { id: string; name: string };
}

/** The exercise of a step, or of its pair's second; undefined for a rest or one with none. */
export function exerciseIn(step: Step | undefined, then = false) {
    const named = then ? (step?.kind === 'reps' ? step.then : undefined) : step;
    return named && !('kind' in named && named.kind === 'rest') && 'exerciseId' in named
        ? named.exerciseId === undefined
            ? undefined
            : { id: named.exerciseId, name: named.name }
        : undefined;
}

/**
 * A ready-made workout with its kept swaps made: each the same reps or time, sets and sides,
 * and no weight, as the old exercise's means nothing for it. Any for a step that no longer
 * comes with that exercise is left out. `nameOf` gives an exercise's name now, if it has one.
 */
export function withKeptSwaps<T extends Pick<Workout, 'blocks'>>(
    workout: T,
    swaps: readonly KeptSwap[],
    nameOf: (exerciseId: string) => string | undefined = () => undefined
): T {
    if (swaps.length === 0) {
        return workout;
    }
    const steps = allSteps(workout).map((step, index) =>
        swaps
            .filter(
                (swap) =>
                    swap.step === index &&
                    exerciseIn(step, swap.then === true)?.id === swap.exerciseId
            )
            .reduce(
                (to, swap) =>
                    swappedStep(
                        to,
                        { id: swap.to.id, name: nameOf(swap.to.id) ?? swap.to.name },
                        [],
                        swap.then === true
                    ),
                step
            )
    );
    return { ...workout, blocks: withSteps(workout.blocks, steps) };
}

/**
 * Your amounts for a step now that its exercise is another: the same reps or times, without
 * the weights, which were the old exercise's.
 */
export function amountsFor(amounts: StepAmounts, exerciseId: string): StepAmounts {
    if ('seconds' in amounts) {
        return { ...amounts, exerciseId };
    }
    const { weight: _weight, sets, ...rest } = amounts;
    return { ...rest, exerciseId, ...(sets ? { sets: sets.map(({ reps }) => ({ reps })) } : {}) };
}

/** Whether a saved one is usable. */
export function isKeptSwap(value: unknown): value is KeptSwap {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const { step, then, exerciseId, to } = value as Record<string, unknown>;
    const { id, name } = (typeof to === 'object' && to !== null ? to : {}) as Record<
        string,
        unknown
    >;
    return (
        Number.isInteger(step) &&
        (step as number) >= 0 &&
        (then === undefined || then === true) &&
        [exerciseId, id, name].every((text) => typeof text === 'string' && text !== '')
    );
}
