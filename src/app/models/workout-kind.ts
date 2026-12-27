/**
 * What kind of workout the Workouts page lists (LIB-10): all, training (anything with more than
 * stretches in it) or stretches, a workout of only stretches (`isActiveRest()`). The Exercises
 * list has the same choice (EXR-6), of exercises that are stretches or aren't. A file of its
 * own, as the settings have it and they're on every page.
 */
export type WorkoutKind = 'all' | 'training' | 'stretches';

export const WORKOUT_KIND_CHOICES: readonly { value: WorkoutKind; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'training', label: 'Training' },
    { value: 'stretches', label: 'Stretches' },
];

export const WORKOUT_KINDS: readonly WorkoutKind[] = WORKOUT_KIND_CHOICES.map(({ value }) => value);
