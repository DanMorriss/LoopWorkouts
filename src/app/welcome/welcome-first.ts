import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AUTH_STORAGE_KEY } from '../shared/state/auth-storage-key';
import { HistoryStore } from '../shared/state/history-store.service';
import { WorkoutStore } from '../shared/state/workout-store.service';

/**
 * Set once the welcome screen's been answered on this device (NAV-3): signed in, or going on
 * as a guest. Signing out and clearing the device remove it, so it's asked again.
 */
export const WELCOMED_KEY = 'welcomed';

/**
 * Set to 'due' as a device new to the app is welcomed, and once the setup's questions start, to
 * the one it's on (e.g. 'equipment'), so coming back part way opens it again: once the welcome
 * screen's answered, Home opens the setup (NAV-4) instead, until it's finished or skipped,
 * which removes it. A device in use before the setup came in never has it, so isn't asked.
 */
export const SETUP_KEY = 'setup';

/**
 * Set once this device has been asked your name: by the setup, answered or skipped, or by
 * Today's card, for a device in use before the setup came in. Then Today doesn't ask (NAV-4).
 */
export const NAME_ASKED_KEY = 'name-asked';

/** SETUP_KEY's value for a setup not started yet. */
export const SETUP_DUE = 'due';

/**
 * Home opens the welcome screen instead (NAV-3) on a device that's new to the app: not signed
 * in, not welcomed yet, and with nothing saved. A device already in use before the welcome
 * screen came in (a guest with workouts or history) counts as welcomed. Once it's answered,
 * Home opens the setup (NAV-4) until that's done.
 */
export const welcomeFirst: CanActivateFn = async () => {
    const answered =
        localStorage.getItem(AUTH_STORAGE_KEY) !== null || localStorage.getItem(WELCOMED_KEY);
    if (answered) {
        return localStorage.getItem(SETUP_KEY) !== null
            ? inject(Router).createUrlTree(['/welcome/setup'])
            : true;
    }
    const history = inject(HistoryStore);
    const workouts = inject(WorkoutStore);
    const router = inject(Router);
    await history.ready;
    if (workouts.workouts().length > 0 || history.entries().length > 0) {
        localStorage.setItem(WELCOMED_KEY, 'guest');
        return true;
    }
    localStorage.setItem(SETUP_KEY, SETUP_DUE);
    return router.createUrlTree(['/welcome']);
};
