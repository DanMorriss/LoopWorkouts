import { HistoryEntry } from './history';
import { joinAnd } from './text';

/** The days a week the ready-made plans train (PLN-6), which the setup offers to pick from. */
export const PLAN_DAYS_A_WEEK = [3, 4] as const;

/** The days of the week, Monday first: a plan's days, and the order This week shows them in. */
export const WEEKDAYS = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
] as const;

/** At most this many workouts on one day, which is more than anyone does. */
export const MAX_WORKOUTS_A_DAY = 10;

/**
 * The weekly plan (PLN-1): which workouts are done on which days, the same every week. Synced
 * as one record of its own, like the library's order, so planning on one device and editing a
 * workout on another don't overwrite each other.
 */
export interface WeekPlan {
    /** For each day, Monday first, the ids of the workouts planned on it, in order. */
    days: string[][];
    /** When it last changed, in ms since the epoch, or 0 if it never has. */
    updatedAt: number;
    /**
     * When each workout was put on its day, by the device's clock, keyed by `plannedKey()`, so a
     * day already gone by when it was planned isn't counted as missed (PLN-3). Missing for
     * those planned before this came in (2026-11-04), which count as they always did.
     */
    plannedAt?: Record<string, number>;
    /**
     * Workouts done on another day this week only (since 2026-11-16), such as a missed one
     * done today instead: `week` is the start of the Monday of that week, by the device's
     * calendar. Other weeks' are ignored, and dropped at the next change.
     */
    moves?: OneOffMove[];
}

/** A workout planned on `from` done on `to` instead, in one week only (`WeekPlan.moves`). */
export interface OneOffMove {
    week: number;
    workoutId: string;
    from: number;
    to: number;
}

/** The key of a workout on a day in `plannedAt`: "2:workout-id" for Wednesday. */
export function plannedKey(day: number, workoutId: string): string {
    return `${day}:${workoutId}`;
}

export const EMPTY_PLAN: WeekPlan = { days: WEEKDAYS.map(() => []), updatedAt: 0 };

/** The days a workout's planned on, from 0 for Monday. */
export function daysPlannedOn(plan: WeekPlan, workoutId: string): number[] {
    return plan.days.flatMap((ids, day) => (ids.includes(workoutId) ? [day] : []));
}

/**
 * What planning a workout on some days and taking it off others did, as the Undo bar says it:
 * "Legs planned on Monday and Thursday", "Legs taken off Friday", or both, "Legs planned on
 * Monday, and taken off Friday".
 */
export function planChangeText(
    name: string,
    added: readonly number[],
    removed: readonly number[]
): string {
    const days = (list: readonly number[]) => joinAnd(list.map((day) => WEEKDAYS[day]));
    const parts = [
        ...(added.length ? [`planned on ${days(added)}`] : []),
        ...(removed.length ? [`taken off ${days(removed)}`] : []),
    ];
    return `${name} ${parts.join(', and ')}`;
}

/** Whether a saved value is a usable plan: seven days of workout ids, and when it changed. */
export function isWeekPlan(value: unknown): value is WeekPlan {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const plan = value as Record<string, unknown>;
    return (
        Array.isArray(plan['days']) &&
        plan['days'].length === WEEKDAYS.length &&
        plan['days'].every(
            (day) =>
                Array.isArray(day) &&
                day.length <= MAX_WORKOUTS_A_DAY &&
                day.every((id) => typeof id === 'string' && id !== '')
        ) &&
        Number.isSafeInteger(plan['updatedAt']) &&
        (plan['updatedAt'] as number) >= 0 &&
        (plan['plannedAt'] === undefined ||
            (typeof plan['plannedAt'] === 'object' && plan['plannedAt'] !== null)) &&
        (plan['moves'] === undefined || Array.isArray(plan['moves']))
    );
}

/** Whether a saved one-off move is usable: a week, a workout, and two days of the week. */
function isMove(value: unknown): value is OneOffMove {
    const move = value as Record<string, unknown> | null;
    const day = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 7;
    return (
        typeof move === 'object' &&
        move !== null &&
        Number.isSafeInteger(move['week']) &&
        typeof move['workoutId'] === 'string' &&
        day(move['from']) &&
        day(move['to']) &&
        move['from'] !== move['to']
    );
}

/**
 * A copy of a plan, so a saved or fetched one shares nothing with what's kept. Of
 * `plannedAt`, only the times of workouts still planned, and only those that are times, are
 * kept; with none, it's left out. Of `moves`, only usable ones of workouts still on the day
 * they're moved from, one for each; with none, it's left out too.
 */
export function copyPlan(plan: WeekPlan): WeekPlan {
    const days = plan.days.map((day) => [...day]);
    const plannedAt: Record<string, number> = {};
    days.forEach((ids, day) =>
        ids.forEach((id) => {
            const at = plan.plannedAt?.[plannedKey(day, id)];
            if (Number.isSafeInteger(at) && at! >= 0) {
                plannedAt[plannedKey(day, id)] = at!;
            }
        })
    );
    const moves = (Array.isArray(plan.moves) ? plan.moves : [])
        .filter(isMove)
        .filter((move) => days[move.from].includes(move.workoutId))
        .filter(
            (move, i, all) =>
                all.findIndex(
                    (other) =>
                        other.week === move.week &&
                        other.workoutId === move.workoutId &&
                        other.from === move.from
                ) === i
        )
        .map(({ week, workoutId, from, to }) => ({ week, workoutId, from, to }));
    return {
        days,
        updatedAt: plan.updatedAt,
        ...(Object.keys(plannedAt).length && { plannedAt }),
        ...(moves.length && { moves }),
    };
}

/** This week's one-off moves, by the device's calendar, at `now`. */
export function movesThisWeek(plan: WeekPlan, now: number): OneOffMove[] {
    const monday = startOfWeek(now);
    return (plan.moves ?? []).filter((move) => move.week === monday);
}

/** Which day of the week `time` is on the device's calendar, from 0 for Monday. */
export function weekdayOf(time: number): number {
    return (new Date(time).getDay() + 6) % 7;
}

/** The start of `time`'s day on the device's calendar, in ms since the epoch. */
export function startOfDay(time: number): number {
    const date = new Date(time);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** The start of the Monday of `time`'s week, on the device's calendar. */
export function startOfWeek(time: number): number {
    const date = new Date(startOfDay(time));
    date.setDate(date.getDate() - weekdayOf(time));
    return date.getTime();
}

/**
 * Where a planned workout is this week (PLN-3): done (it was run that day, finished or
 * stopped), missed (its day has gone by without it), due today, still to come, or from next
 * week (its day had already gone by this week when it was planned, so it isn't counted). An
 * active rest workout whose day went by without it was rested, not missed: it's optional.
 */
export type PlannedStatus = 'done' | 'missed' | 'rested' | 'today' | 'to come' | 'next week';

export interface PlannedWorkout {
    workoutId: string;
    status: PlannedStatus;
    /** Active rest (see `isActiveRest`): there if you fancy it, not training. */
    activeRest?: true;
    /** The day it's planned on, when it's moved to this one this week only (`WeekPlan.moves`). */
    movedFrom?: number;
}

/**
 * How a planned workout's place this week reads, e.g. "Done", on the Plan page and in Today's
 * week. "To come" says nothing.
 */
export const PLANNED_STATUS_TEXT: Record<PlannedStatus, string> = {
    done: 'Done',
    missed: 'Missed',
    rested: 'Rested',
    today: 'Due',
    'to come': '',
    'next week': 'From next week',
};

/**
 * Each training workout planned this week, by id, with a colour from 1 to 4 (the plan
 * colours, `--plan-1` to `--plan-4`), in the order they first come in the week, going round
 * again past four, so a workout has the same colour every day it's on, as a ready-made plan's
 * card colours them. Active rest has none.
 */
export function planColours(week: readonly (readonly PlannedWorkout[])[]): Map<string, number> {
    const colours = new Map<string, number>();
    for (const item of week.flat()) {
        if (!item.activeRest && !colours.has(item.workoutId)) {
            colours.set(item.workoutId, (colours.size % 4) + 1);
        }
    }
    return colours;
}

/**
 * This week's plan, day by day from Monday, with where each workout planned is (see
 * `PlannedStatus`). Workouts no longer in the library are left out (`exists`), and those
 * that are active rest (`isActiveRest`) are marked so. One moved to another day this week only
 * is on that day, at its end, marked with the day it came from (`movedFrom`), unless it's
 * planned there already.
 */
export function thisWeek(
    plan: WeekPlan,
    entries: readonly Pick<HistoryEntry, 'workoutId' | 'startedAt'>[],
    now: number,
    exists: (workoutId: string) => boolean,
    isActiveRest: (workoutId: string) => boolean = () => false
): PlannedWorkout[][] {
    const today = weekdayOf(now);
    const monday = startOfWeek(now);
    // Which workouts were run on which day this week
    const ran = new Set<string>();
    for (const entry of entries) {
        if (entry.startedAt >= monday && entry.startedAt <= now) {
            ran.add(`${weekdayOf(entry.startedAt)}/${entry.workoutId}`);
        }
    }
    const statusOf = (
        workoutId: string,
        day: number,
        activeRest: boolean,
        moved = false
    ): PlannedStatus => {
        if (ran.has(`${day}/${workoutId}`)) {
            return 'done';
        }
        if (day === today) {
            return 'today';
        }
        if (day > today) {
            return 'to come';
        }
        // Planned once its day this week had gone by: it starts next week
        const plannedAt = plan.plannedAt?.[plannedKey(day, workoutId)];
        if (!moved && plannedAt !== undefined && plannedAt >= dayAfter(monday, day)) {
            return 'next week';
        }
        return activeRest ? 'rested' : 'missed';
    };
    const moves = movesThisWeek(plan, now).filter(
        (move) => !plan.days[move.to].includes(move.workoutId)
    );
    const movedOff = (day: number, workoutId: string) =>
        moves.some((move) => move.from === day && move.workoutId === workoutId);
    const shown = plan.days.map((ids, day) => [
        ...ids
            .filter((workoutId) => !movedOff(day, workoutId))
            .map((workoutId) => ({ workoutId, movedFrom: undefined as number | undefined })),
        ...moves
            .filter((move) => move.to === day)
            .map(({ workoutId, from }) => ({ workoutId, movedFrom: from as number | undefined })),
    ]);
    return shown.map((items, day) =>
        items
            .filter(({ workoutId }) => exists(workoutId))
            .map(({ workoutId, movedFrom }): PlannedWorkout => {
                const activeRest = isActiveRest(workoutId);
                // Moved here, it's this day's, whenever it was planned
                const status =
                    movedFrom === undefined
                        ? statusOf(workoutId, day, activeRest)
                        : statusOf(workoutId, day, activeRest, true);
                return {
                    workoutId,
                    status,
                    ...(activeRest && { activeRest: true as const }),
                    ...(movedFrom !== undefined && { movedFrom }),
                };
            })
    );
}

/**
 * The next day after `today` (0 for Monday) with training planned this week, or -1 for none:
 * a day of only active rest is passed over.
 */
export function nextPlannedDay(
    week: readonly (readonly PlannedWorkout[])[],
    today: number
): number {
    return week.findIndex(
        (planned, day) => day > today && planned.some((item) => !item.activeRest)
    );
}

/**
 * Whether a workout on `day` of `week` (from `thisWeek()`) can be done today instead, this week
 * only (`PlanStore.moveThisWeek`): one not today's, not done, not moved already, and not
 * planned today too.
 */
export function canDoToday(
    week: readonly (readonly PlannedWorkout[])[],
    day: number,
    item: PlannedWorkout,
    today: number
): boolean {
    return (
        day !== today &&
        item.movedFrom === undefined &&
        item.status !== 'done' &&
        !week[today].some((other) => other.workoutId === item.workoutId)
    );
}

/**
 * On a rest day (nothing planned today), the training missed this week that could be done
 * today instead (`canDoToday`): the latest missed, as the one nearest to mind. Null on a day
 * with something planned, or with none missed.
 */
export function missedToDoToday(
    week: readonly (readonly PlannedWorkout[])[],
    today: number
): { day: number; workoutId: string } | null {
    if (week[today].length) {
        return null;
    }
    for (let day = today - 1; day >= 0; day--) {
        const item = week[day].find(
            (one) => one.status === 'missed' && !one.activeRest && canDoToday(week, day, one, today)
        );
        if (item) {
            return { day, workoutId: item.workoutId };
        }
    }
    return null;
}

/** The start of the day after `monday`'s `day` (from 0), on the device's calendar. */
function dayAfter(monday: number, day: number): number {
    const date = new Date(monday);
    date.setDate(date.getDate() + day + 1);
    return date.getTime();
}
