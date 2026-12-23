import { MUSCLE_LABELS, MuscleGroup } from '../models/exercise';
import { PUSH_PULL_CHOICES, PushPull } from '../models/push-pull';

const ALL_MUSCLES = Object.keys(MUSCLE_LABELS) as MuscleGroup[];
const PUSH_PULL = PUSH_PULL_CHOICES.map(({ value }) => value);

/** Reads ?muscles=quads,glutes as muscle ids in order. */
export function parseMusclesParam(value: string | null): MuscleGroup[] {
    return parseList(value, ALL_MUSCLES);
}

/** Reads ?movement=push,pull in the same way. */
export function parseMovementParam(value: string | null): PushPull[] {
    return parseList(value, PUSH_PULL);
}

/** What the Exercises list is cut down to and where it was opened from, as its address has it. */
export function listQueryParams(list: {
    query: string | null;
    movement: readonly PushPull[];
    muscles: readonly MuscleGroup[];
    from: string | null;
}): Record<string, string> {
    const params = {
        q: list.query,
        movement: serialiseListParam(list.movement),
        muscles: serialiseListParam(list.muscles),
        from: list.from,
    };
    return Object.fromEntries(
        Object.entries(params).flatMap(([key, value]) => (value ? [[key, value]] : []))
    );
}

/** Writes what's picked for the URL query, or null to clear it. */
export function serialiseListParam(picked: readonly string[]): string | null {
    return picked.length > 0 ? picked.join(',') : null;
}

/** The known values in a comma-separated list, each once, in its order. */
function parseList<T extends string>(value: string | null, known: readonly T[]): T[] {
    const tokens = (value ?? '').split(',').map((token) => token.trim());
    return [...new Set(tokens)].flatMap((token) => known.find((k) => k === token) ?? []);
}
