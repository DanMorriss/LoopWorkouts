/**
 * How long a workout takes, in the bands the Workouts page is filtered by, on the whole minutes
 * its card shows, so none falls between two.
 */
export type WorkoutLength = 'to-15' | 'to-30' | 'to-45' | 'over-45';

export const WORKOUT_LENGTH_CHOICES: readonly { value: WorkoutLength; label: string }[] = [
    { value: 'to-15', label: 'Up to 15 min' },
    { value: 'to-30', label: '16–30 min' },
    { value: 'to-45', label: '31–45 min' },
    { value: 'over-45', label: 'Over 45 min' },
];

/** The band a workout of so many minutes is in. */
export function workoutLength(minutes: number): WorkoutLength {
    if (minutes <= 15) {
        return 'to-15';
    }
    if (minutes <= 30) {
        return 'to-30';
    }
    return minutes <= 45 ? 'to-45' : 'over-45';
}
