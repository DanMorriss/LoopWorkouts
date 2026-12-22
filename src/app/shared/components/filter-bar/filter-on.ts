import { MUSCLE_LABELS, MuscleGroup } from '../../../models/exercise';

/** A filter that's on, as a page shows it: what it's called, and how to take it off. */
export interface FilterOn {
    id: string;
    label: string;
    off: () => void;
}

/** The picked muscles, each a filter that's on; `set` keeps those left as one's taken off. */
export function musclesOn(
    picked: readonly MuscleGroup[],
    set: (left: MuscleGroup[]) => void
): FilterOn[] {
    return picked.map((muscle) => ({
        id: muscle,
        label: MUSCLE_LABELS[muscle],
        off: () => set(picked.filter((m) => m !== muscle)),
    }));
}

/** Only what I have, as a filter that's on. */
export function kitOn(off: () => void): FilterOn {
    return { id: 'kit', label: 'What I have', off };
}
