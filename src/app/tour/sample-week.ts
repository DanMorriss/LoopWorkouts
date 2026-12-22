import { HistoryEntry } from '../models/history';
import { startOfDay, WeekPlan, weekdayOf, WEEKDAYS } from '../models/plan';
import { Step, Workout } from '../models/workout';

function lift(id: string, name: string): Step {
    return { kind: 'reps', reps: 10, name, exerciseId: `builtin:${id}` };
}

function example(id: string, title: string, steps: Step[]): Workout {
    return {
        id: `example:${id}`,
        title,
        updatedAt: 0,
        repeats: 1,
        blocks: steps.map((step) => ({
            kind: 'group',
            rounds: 3,
            restSeconds: 60,
            steps: [step],
        })),
    };
}

const PUSH = example('push', 'Push', [
    lift('bench-press', 'Bench press'),
    lift('overhead-press', 'Overhead press'),
]);
const PULL = example('pull', 'Pull', [
    lift('barbell-row', 'Barbell row'),
    lift('pull-up', 'Pull-up'),
]);
const LEGS = example('legs', 'Legs', [
    lift('back-squat', 'Back squat'),
    lift('romanian-deadlift', 'Romanian deadlift'),
]);

/** An example week: its workouts, the plan they're on, and what's been done of it. */
export interface SampleWeek {
    workouts: readonly Workout[];
    plan: WeekPlan;
    entries: readonly Pick<HistoryEntry, 'workoutId' | 'startedAt'>[];
}

/**
 * An example week for the tour of the Plan page (PLN-8), round the day it is at `now`: one due
 * today, one done yesterday, one missed the day before and two to come, as far as the week
 * goes, so a Monday's has none done or missed. Shown in place of an empty plan, never saved.
 */
export function sampleWeek(now: number): SampleWeek {
    const today = weekdayOf(now);
    const days: string[][] = WEEKDAYS.map(() => []);
    const plan = (daysOn: number, workout: Workout) => days[today + daysOn]?.push(workout.id);
    plan(-2, LEGS);
    plan(-1, PUSH);
    plan(0, PULL);
    plan(2, LEGS);
    plan(4, PUSH);
    const yesterday = new Date(startOfDay(now));
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(12);
    return {
        workouts: [PUSH, PULL, LEGS],
        plan: { days, updatedAt: 0 },
        entries: [{ workoutId: PUSH.id, startedAt: yesterday.getTime() }],
    };
}
