import { MUSCLE_LABELS, MuscleGroup } from '../../../models/exercise';
import { WORKOUT_KIND_CHOICES, WorkoutKind } from '../../../models/workout-kind';

/** A filter that's on, as a page shows it: what it's called, and how to take it off. */
export interface FilterOn {
    id: string;
    label: string;
    off: () => void;
}

/** The picked choices, each a filter that's on; `set` keeps those left as one's taken off. */
export function choicesOn<T extends string>(
    choices: readonly { value: T; label: string }[],
    picked: readonly T[],
    set: (left: T[]) => void
): FilterOn[] {
    return choices
        .filter(({ value }) => picked.includes(value))
        .map(({ value, label }) => ({
            id: value,
            label,
            off: () => set(picked.filter((other) => other !== value)),
        }));
}

/** The picked muscles, as `choicesOn()` has them, but in the order they were picked. */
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

/** Training or Stretches, as a filter that's on; All is none. */
export function kindOn(kind: WorkoutKind, off: () => void): FilterOn[] {
    return WORKOUT_KIND_CHOICES.filter(({ value }) => value === kind && value !== 'all').map(
        ({ label }) => ({ id: 'kind', label, off })
    );
}

/** Only what I have, as a filter that's on. */
export function kitOn(off: () => void): FilterOn {
    return { id: 'kit', label: 'What I have', off };
}
