/** Set once the tour of the app's been taken, or turned down. */
export const TOUR_KEY = 'tour';
/** Set once the tour of Create has been shown. */
export const CREATE_TOUR_KEY = 'tour-create';
/** Set once the tip on Create's first Join with next has been shown. */
export const JOIN_TIP_KEY = 'tip-join';
/** Set once the tour of the workout page has been shown. */
export const WORKOUT_TOUR_KEY = 'tour-workout';
/** Set once the tour of the Plan page has been shown. */
export const PLAN_TOUR_KEY = 'tour-plan';
/** Set once the tour of an exercise's page has been shown. */
export const EXERCISE_TOUR_KEY = 'tour-exercise';

/** What each tour seen is kept under, on the device and in the profile. Fixed once released. */
export const TOUR_KEYS = [
    TOUR_KEY,
    CREATE_TOUR_KEY,
    JOIN_TIP_KEY,
    WORKOUT_TOUR_KEY,
    PLAN_TOUR_KEY,
    EXERCISE_TOUR_KEY,
] as const;

export type TourKey = (typeof TOUR_KEYS)[number];

/** A profile's tours seen, as a field to spread in; none if there aren't any it knows. */
export function toursSeenOf(value: unknown): { toursSeen?: TourKey[] } {
    const toursSeen = Array.isArray(value) ? TOUR_KEYS.filter((key) => value.includes(key)) : [];
    return toursSeen.length > 0 ? { toursSeen } : {};
}
