/**
 * How a page shows a heart's change, where making a workout a favourite or not moves it in a
 * list. Provided by the page; without one, the heart just makes the change.
 */
export abstract class FavouriteChange {
    /** Makes `change`, to whether the workout with this id is a favourite, and shows it. */
    abstract around(id: string, change: () => void): void;
}
