import { HistoryEntry, LoggedSet } from '../models/history';

const DAY_MS = 24 * 60 * 60 * 1000;

/** One example workout: how many days ago, its title, length and sets. */
interface Example {
    daysAgo: number;
    title: string;
    minutes: number;
    sets: readonly ExampleSet[];
}

/**
 * An exercise as the examples do it, getting better: a rep more every other time, from
 * `firstReps`, so its chart climbs; and in the last 7 days, a rep more again (`beats`), a new
 * best, or the same as last time, which isn't one.
 */
interface ExampleSet {
    name: string;
    exerciseId: string;
    firstReps: number;
    weight?: number;
    beats: boolean;
}

// A home kettlebell trainer's three workouts, the people the app is for first: three or so a
// week, over twelve weeks, the last three in the last 7 days, so the time per week, the
// muscles this week and the log all have something in them, and three new bests this week
const SWINGS: readonly ExampleSet[] = [
    {
        name: 'Kettlebell swing',
        exerciseId: 'builtin:kettlebell-swing',
        firstReps: 12,
        weight: 16,
        beats: true,
    },
    {
        name: 'Kettlebell press',
        exerciseId: 'builtin:kettlebell-press',
        firstReps: 5,
        weight: 12,
        beats: false,
    },
    { name: 'Push-ups', exerciseId: 'builtin:push-up', firstReps: 10, beats: true },
];
const SQUATS: readonly ExampleSet[] = [
    {
        name: 'Goblet squat',
        exerciseId: 'builtin:goblet-squat',
        firstReps: 8,
        weight: 16,
        beats: true,
    },
    { name: 'Reverse lunge', exerciseId: 'builtin:reverse-lunge', firstReps: 8, beats: false },
];
const ROWS: readonly ExampleSet[] = [
    {
        name: 'Chainsaw row',
        exerciseId: 'builtin:chainsaw-row',
        firstReps: 8,
        weight: 16,
        beats: false,
    },
    {
        name: 'Kettlebell swing',
        exerciseId: 'builtin:kettlebell-swing',
        firstReps: 12,
        weight: 16,
        beats: false,
    },
];
const WORKOUTS = [
    { title: 'Swings and presses', sets: SWINGS },
    { title: 'Squats and lunges', sets: SQUATS },
    { title: 'Rows and swings', sets: ROWS },
];

const EXAMPLES: Example[] = [
    1, 3, 6, 9, 11, 13, 16, 19, 23, 26, 30, 33, 37, 40, 44, 47, 51, 54, 58, 61, 65, 68, 72, 75, 79,
].map(
    (daysAgo, i): Example => ({
        daysAgo,
        ...WORKOUTS[i % 3],
        minutes: 25 + ((i * 7) % 15),
    })
);

/** How many reps an exercise's sets were the `time`th time it was done (0 the first). */
function repsAt(set: ExampleSet, time: number, times: number): number {
    const last = time === times - 1;
    const before = set.firstReps + Math.floor((last ? time - 1 : time) / 2);
    return last && set.beats ? before + 1 : before;
}

/**
 * Example workouts for the tour's look at Progress (NAV-8), relative to `now`: shown in place
 * of an empty history, never saved. Each set is done three times.
 */
export function sampleHistory(now: number): HistoryEntry[] {
    // Each exercise's times, oldest first, as its reps count up from there
    const times = new Map<string, number>();
    for (const { sets } of EXAMPLES) {
        for (const { exerciseId } of sets) {
            times.set(exerciseId, (times.get(exerciseId) ?? 0) + 1);
        }
    }
    const done = new Map<string, number>();
    return [...EXAMPLES]
        .reverse()
        .map(({ daysAgo, title, minutes, sets }): HistoryEntry => {
            const startedAt = now - daysAgo * DAY_MS;
            const logged: LoggedSet[] = sets.flatMap((set, step) => {
                const time = done.get(set.exerciseId) ?? 0;
                done.set(set.exerciseId, time + 1);
                const reps = repsAt(set, time, times.get(set.exerciseId) ?? 0);
                return [0, 1, 2].map(
                    (number): LoggedSet => ({
                        round: 0,
                        step,
                        set: number,
                        name: set.name,
                        reps,
                        exerciseId: set.exerciseId,
                        ...(set.weight ? { weight: set.weight } : {}),
                    })
                );
            });
            return {
                id: `sample-${daysAgo}`,
                workoutId: `sample-${title}`,
                title,
                startedAt,
                endedAt: startedAt + minutes * 60_000,
                updatedAt: startedAt,
                activeSeconds: minutes * 60,
                roundsCompleted: 1,
                totalRounds: 1,
                outcome: 'finished',
                sets: logged,
            };
        })
        .reverse();
}
