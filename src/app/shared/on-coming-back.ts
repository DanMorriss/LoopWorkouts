import { DestroyRef } from '@angular/core';

/**
 * Calls `then` on coming back to the app, if it's been `everyMs` since it was opened or last
 * called: for what's looked up as the app opens, as a phone can keep it open for days.
 */
export function onComingBack(
    document: Document,
    destroyRef: DestroyRef,
    everyMs: number,
    then: () => void
) {
    let last = Date.now();
    const shown = () => {
        const now = Date.now();
        if (document.visibilityState === 'visible' && now - last >= everyMs) {
            last = now;
            then();
        }
    };
    document.addEventListener('visibilitychange', shown);
    destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', shown));
}
