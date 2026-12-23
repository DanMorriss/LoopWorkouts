export type WeightUnit = 'kg' | 'lb';
export const WEIGHT_UNITS: readonly WeightUnit[] = ['kg', 'lb'];

export const KG_PER_LB = 0.45359237;

/** The heaviest a rep step's weight can be, in kg. */
export const MAX_WEIGHT_KG = 300;

/** The wheel's top weight in each unit (about 300 kg either way). */
export const MAX_WEIGHT: Record<WeightUnit, number> = { kg: 300, lb: 660 };

/** How much a suggested next weight goes up by (PRG-5): the smallest usual plates. */
export const WEIGHT_INCREASE: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };

/** Weights are picked in steps of this, in either unit: e.g. 22.5 kg or 47.5 lb. */
export const WEIGHT_STEP = 0.5;

/**
 * A weight saved in kg, as shown in `unit`: to the nearest WEIGHT_STEP, and no more than
 * the wheel goes up to.
 */
export function weightIn(kg: number, unit: WeightUnit): number {
    const value = unit === 'kg' ? kg : kg / KG_PER_LB;
    return Math.min(MAX_WEIGHT[unit], Math.round(value / WEIGHT_STEP) * WEIGHT_STEP);
}

/** A total of weight × reps (volume), as shown in `unit`: to the nearest whole kg or lb. */
export function volumeIn(kg: number, unit: WeightUnit): number {
    return Math.round(unit === 'kg' ? kg : kg / KG_PER_LB);
}

/** A weight picked in `unit`, in kg to the gram, as it's saved. */
export function weightToKg(value: number, unit: WeightUnit): number {
    const kg = unit === 'kg' ? value : value * KG_PER_LB;
    return Math.round(kg * 1000) / 1000;
}

/** e.g. "60 kg", "22.5 kg" or "135 lb". */
export function formatWeight(kg: number, unit: WeightUnit): string {
    return `${weightIn(kg, unit)} ${unit}`;
}

/** A weight wheel's row for none. */
const NO_WEIGHT = { value: 0, label: '–', spokenLabel: 'none' };

/** A weight wheel's rows from one weight to another, in halves. */
function weightsFrom(first: number, last: number): { value: number; label: string }[] {
    return Array.from({ length: (last - first) / WEIGHT_STEP + 1 }, (_, i) => {
        const weight = first + i * WEIGHT_STEP;
        return { value: weight, label: String(weight) };
    });
}

/** The weight wheel's options in `unit`: none, then halves up to the top, e.g. 22.5. */
export function weightOptions(
    unit: WeightUnit
): { value: number; label: string; spokenLabel?: string }[] {
    return [NO_WEIGHT, ...weightsFrom(WEIGHT_STEP, MAX_WEIGHT[unit])];
}

/** A wheel's options with none (its first) moved to just before `weight`. */
export function withNoneAt<T extends { value: number }>(weight: number, options: T[]): T[] {
    const [none, ...weights] = options;
    const at = weights.findIndex((option) => option.value >= weight);
    return [...weights.slice(0, at), none, ...weights.slice(at)];
}

/**
 * A saved kettlebell weight in kg (PRG-14), or null if it isn't one: more than nothing, and no
 * more than a rep step's weight can be.
 */
export function readKettlebellKg(value: unknown): number | null {
    return typeof value === 'number' && value > 0 && value <= MAX_WEIGHT_KG ? value : null;
}

/**
 * A kettlebell's weight picked in `unit` (PRG-14), to the nearest WEIGHT_STEP as a rep step's
 * is, in kg as it's saved, or null for none: not a number, or out of range.
 */
export function kettlebellToKg(value: number, unit: WeightUnit): number | null {
    if (!Number.isFinite(value)) {
        return null;
    }
    return readKettlebellKg(weightToKg(Math.round(value / WEIGHT_STEP) * WEIGHT_STEP, unit));
}

/** The lightest and heaviest a body weight can be (CAL-2), in kg: about 44 to 661 lb. */
export const BODY_WEIGHT_RANGE_KG = { min: 20, max: 300 };

/** The body weight wheel's options in `unit`: none, then halves through the range. */
export function bodyWeightOptions(
    unit: WeightUnit
): { value: number; label: string; spokenLabel?: string }[] {
    const { min, max } = BODY_WEIGHT_RANGE_KG;
    // In lb, the whole pounds inside it: 45 to 661
    const [first, last] =
        unit === 'kg' ? [min, max] : [Math.ceil(min / KG_PER_LB), Math.floor(max / KG_PER_LB)];
    return [NO_WEIGHT, ...weightsFrom(first, last)];
}

/**
 * A body weight picked in `unit`, to one decimal place, in kg to the gram as it's saved, or
 * null for none: not a number, or out of range.
 */
export function bodyWeightToKg(value: number, unit: WeightUnit): number | null {
    if (!Number.isFinite(value)) {
        return null;
    }
    const kg = weightToKg(Math.round(value * 10) / 10, unit);
    return kg >= BODY_WEIGHT_RANGE_KG.min && kg <= BODY_WEIGHT_RANGE_KG.max ? kg : null;
}

/** A body weight saved in kg, as shown in `unit`: to one decimal place, e.g. 72.5. */
export function bodyWeightIn(kg: number, unit: WeightUnit): number {
    const value = unit === 'kg' ? kg : kg / KG_PER_LB;
    return Math.round(value * 10) / 10;
}

/**
 * Your body weight as it syncs, with consent (CAL-6): in kg, or null for none given, and when
 * it last changed, in ms since the epoch.
 */
export interface BodyWeightRecord {
    kg: number | null;
    updatedAt: number;
}

/** A body weight, in kg, as it's kept: in range, or null for none. Anything else is undefined. */
export function readBodyWeightKg(value: unknown): number | null | undefined {
    if (value === null) {
        return null;
    }
    return typeof value === 'number' &&
        value >= BODY_WEIGHT_RANGE_KG.min &&
        value <= BODY_WEIGHT_RANGE_KG.max
        ? value
        : undefined;
}
