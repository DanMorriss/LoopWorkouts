import { Service, signal } from '@angular/core';
import { TOUR_KEYS, TourKey } from '../../models/tours-seen';

/**
 * Which tours have been seen, here or on another device signed in to the account, each kept
 * in localStorage. Signing out keeps them, so signing in again doesn't show them again.
 * `SettingsStore.tourSeen()` adds one, as they sync with the profile.
 */
@Service()
export class ToursSeen {
    /** Changes as one's added, for what's shown by them. */
    private readonly added = signal(0);
    /** Seen, but storage was full: they're not shown again until the app's next opened. */
    private readonly unsaved = new Set<TourKey>();

    /** Whether it's been seen; with storage blocked, it counts as seen, so it isn't shown each time. */
    has(key: TourKey): boolean {
        this.added();
        try {
            return localStorage.getItem(key) !== null || this.unsaved.has(key);
        } catch {
            return true;
        }
    }

    all(): TourKey[] {
        return TOUR_KEYS.filter((key) => this.has(key));
    }

    /** Adds them, giving whether they could be saved. */
    add(keys: readonly TourKey[]): boolean {
        let saved = true;
        try {
            keys.forEach((key) => localStorage.setItem(key, 'seen'));
        } catch {
            keys.forEach((key) => this.unsaved.add(key));
            saved = false;
        }
        this.added.update((added) => added + 1);
        return saved;
    }
}
