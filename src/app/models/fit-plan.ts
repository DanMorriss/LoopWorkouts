import { BuiltInPlan, planWorkouts, trainingDays } from './built-in-plans';
import { joinAnd } from './text';
import { WEEKDAYS } from './plan';

/**
 * A plan's days as they come, Monday first: which of its days is on each day of the week, as
 * a plan card keeps it (`order[day]` is the plan's day shown there).
 */
export function inOrder(): number[] {
    return WEEKDAYS.map((_, day) => day);
}

/** The plan's days, Monday first, in `order` (see `inOrder`). */
export function inDayOrder<T>(days: readonly T[], order: readonly number[]): T[] {
    return order.map((day) => days[day]);
}

/**
 * A plan fitted to the days you can train (PLN-6, since 2026-11-16), as an order of its days
 * (see `inOrder`), or null when there are fewer of those than it has training days. Its
 * training days go, in their order, onto as many of yours as it needs, spread round the week
 * as evenly as they can be (the fewest days in a row, counting Sunday to Monday), and on a tie
 * as near to where they were as can be. Each day of active rest goes on the nearest day left to
 * where it was, and the rest days on what's left, in their order.
 */
export function fitToDays(
    plan: Pick<BuiltInPlan, 'days'>,
    days: readonly number[]
): number[] | null {
    const training = trainingDays(plan);
    const free = [...new Set(days)].filter((day) => day >= 0 && day < 7).sort((a, b) => a - b);
    if (free.length < training.length) {
        return null;
    }
    const chosen = spreadPick(free, training);
    const order: (number | null)[] = WEEKDAYS.map(() => null);
    chosen.forEach((day, i) => (order[day] = training[i]));
    // Active rest, each nearest to where it was; then the rest days
    const left = () => order.flatMap((day, i) => (day === null ? [i] : []));
    const others = plan.days.flatMap((_, day) => (training.includes(day) ? [] : [day]));
    const activeRest = others.filter((day) => plan.days[day].length > 0);
    for (const day of activeRest) {
        const nearest = left().reduce((best, i) =>
            Math.abs(i - day) < Math.abs(best - day) ? i : best
        );
        order[nearest] = day;
    }
    const rest = others.filter((day) => plan.days[day].length === 0);
    left().forEach((i, n) => (order[i] = rest[n]));
    return order as number[];
}

/**
 * `count` of the sorted `free` days, spread round the week as evenly as they can be, and on a
 * tie nearest to `near`'s days, in order. There are at most 35 ways to pick them, so each is
 * tried.
 */
function spreadPick(free: readonly number[], near: readonly number[]): number[] {
    let best: number[] = [];
    let bestGap = -1;
    let bestDistance = Infinity;
    const tryPick = (picked: number[], from: number) => {
        if (picked.length === near.length) {
            const gap = smallestGap(picked);
            const distance = picked.reduce((sum, day, i) => sum + Math.abs(day - near[i]), 0);
            if (gap > bestGap || (gap === bestGap && distance < bestDistance)) {
                [best, bestGap, bestDistance] = [[...picked], gap, distance];
            }
            return;
        }
        for (let i = from; i < free.length; i++) {
            tryPick([...picked, free[i]], i + 1);
        }
    };
    tryPick([], 0);
    return best;
}

/** The fewest days from one of `days` to the next, round the week. */
function smallestGap(days: readonly number[]): number {
    if (days.length < 2) {
        return 7;
    }
    return Math.min(...days.map((day, i) => (days[(i + 1) % days.length] - day + 7) % 7 || 7));
}

/** The days suggested for a number of days a week, from 0 for Monday, with rest between. */
export function suggestedDays(daysAWeek: number): number[] {
    return daysAWeek === 4 ? [0, 1, 3, 4] : [0, 2, 4];
}

/** "once", "twice" or "3 times". */
function times(count: number): string {
    return count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`;
}

/**
 * `plan` made to train one day a week more or fewer (since 2026-12-03, for the days a week
 * asked for in the setup): one more repeats its training day whose workouts come up least
 * (the first, on a tie), after its last; one fewer leaves out its last. Its days are then
 * spread round the week as `fitToDays` spreads them, its title says how many days it is, its
 * description is its `changedDescription`, and `note` says what changed, e.g. "For 4 days,
 * Kettlebell swing ladder and Core in 15 twice, not once.". As it is if it trains `count`
 * days already, or isn't one off.
 */
export function withDaysAWeek(plan: BuiltInPlan, count: number): BuiltInPlan {
    const training = trainingDays(plan);
    const all = plan.days.flat();
    const uses = (id: string) => all.filter((planned) => planned === id).length;
    const days = plan.days.map((ids) => [...ids]);
    let changed: number;
    if (count === training.length + 1) {
        const fewest = (day: number) => Math.min(...plan.days[day].map(uses));
        changed = training.reduce((best, day) => (fewest(day) < fewest(best) ? day : best));
        // After its last, so it comes round in turn, e.g. full body, swings, full body, swings
        const empty = days.flatMap((ids, day) => (ids.length ? [] : [day]));
        const free = empty.find((day) => day > training[training.length - 1]) ?? empty[0];
        if (free === undefined) {
            return plan;
        }
        days[free] = [...plan.days[changed]];
    } else if (count === training.length - 1) {
        changed = training[training.length - 1];
        days[changed] = [];
    } else {
        return plan;
    }
    const ids = plan.days[changed];
    const titles = planWorkouts({ days: [ids] }).map((workout) => workout.title);
    const before = uses(ids[0]);
    const after = days.flat().filter((id) => id === ids[0]).length;
    const note = after
        ? `For ${count} days, ${joinAnd(titles)} ${times(after)}, not ${times(before)}.`
        : `For ${count} days, without ${joinAnd(titles)}.`;
    const order = fitToDays({ days }, suggestedDays(count)) ?? inOrder();
    return {
        ...plan,
        title: plan.title.replace(/\d+(?=-day| days)/, String(count)),
        description: plan.changedDescription,
        days: inDayOrder(days, order),
        note,
    };
}

/**
 * The plans to offer for the days a week asked for (null for any): those training that many
 * first, then the others, each made to train that many (`withDaysAWeek`), in their order.
 */
export function plansForDays(
    plans: readonly BuiltInPlan[],
    daysAWeek: number | null
): BuiltInPlan[] {
    if (daysAWeek === null) {
        return [...plans];
    }
    const asked = (plan: BuiltInPlan) => trainingDays(plan).length === daysAWeek;
    return [
        ...plans.filter(asked),
        ...plans.filter((plan) => !asked(plan)).map((plan) => withDaysAWeek(plan, daysAWeek)),
    ];
}
