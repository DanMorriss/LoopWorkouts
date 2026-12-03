import { BuiltInPlan, nextTraining } from '../../models/built-in-plans';
import { WEEKDAYS, weekdayOf } from '../../models/plan';
import { Workout } from '../../models/workout';

/** "You're all set", by name if there is one. */
export function allSet(name: string): string {
    return name ? `You're all set, ${name}` : "You're all set";
}

/** What Today says once the setup's answered to the end. */
export function allSetText(name: string): string {
    return `${allSet(name)}. Change any of it on You, under Profile.`;
}

/**
 * How the setup ends once its week is planned with `plan` (NAV-4): with training today, that
 * workout, to offer to start now; else what Today says, naming the first workout and its day
 * ("next Monday" once this week's days have gone by).
 */
export function plannedWeek(
    plan: BuiltInPlan,
    name: string,
    find: (id: string) => Workout | null,
    now: number
): { today: Workout | null; message: string } {
    const weekday = weekdayOf(now);
    const next = nextTraining(plan, weekday);
    const workout = next && find(next.id);
    if (!next || !workout) {
        return { today: null, message: allSetText(name) };
    }
    if (next.day === weekday) {
        return { today: workout, message: '' };
    }
    const when = `${next.day < weekday ? 'next ' : ''}${WEEKDAYS[next.day]}`;
    const title = workout.title.trim() || 'Untitled workout';
    return {
        today: null,
        message: `${allSet(name)}. First up: ${title}, on ${when}.`,
    };
}
