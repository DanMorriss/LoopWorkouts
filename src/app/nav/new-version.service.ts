import { DOCUMENT, effect, inject, Injector, Service, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { isNativeApp } from '../shared/native/native-app';
import { injectCurrentUrl, pathOf } from '../shared/navigation/current-url';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { UndoService } from '../shared/undo/undo.service';
import { OLD_HOST } from './moved-banner/address-move.service';
import { TABS } from './tab-bar/tabs';

/** How long after one look for a new version coming back to the app looks for another. */
const LOOK_AGAIN_MS = 60 * 60 * 1000;

/**
 * Whether the site keeps itself on this device, to open with no signal (NAV-10): not in the
 * iPhone and Android apps, which have their files in them, nor on the old address, which
 * moves people on.
 */
export function keepsItself(hostname: string): boolean {
    return !isNativeApp() && hostname !== OLD_HOST;
}

/**
 * Says when a new version of the app is ready, with Refresh to start it (NAV-10). The service
 * worker opens the version it has, then fetches a newer one, which starts the next time the
 * app's opened anyway. So it's said once, and only where there's nothing to interrupt: on a
 * tab's own page, with no workout going and nothing else in the bar.
 */
@Service()
export class NewVersionService {
    private readonly updates = inject(SwUpdate);
    private readonly undo = inject(UndoService);
    private readonly workouts = inject(WorkoutStore);
    private readonly document = inject(DOCUMENT);
    private readonly injector = inject(Injector);
    private readonly url = injectCurrentUrl();
    /** One's ready, and it hasn't been said yet. */
    private readonly ready = signal(false);
    private lookedAt = Date.now();

    start() {
        if (!this.updates.isEnabled) {
            return;
        }
        this.updates.versionUpdates.subscribe(({ type }) => {
            if (type === 'VERSION_READY') {
                this.ready.set(true);
            }
        });
        // It looks each time the app's opened, but a phone can keep it open for days
        this.document.addEventListener('visibilitychange', () => this.lookAgain());
        effect(
            () => {
                if (this.ready() && this.nothingToInterrupt()) {
                    this.ready.set(false);
                    this.undo.notify('A new version is ready', {
                        action: { label: 'Refresh', run: () => this.refresh() },
                    });
                }
            },
            { injector: this.injector }
        );
    }

    private nothingToInterrupt(): boolean {
        const page = pathOf(this.url());
        return (
            TABS.some(({ path }) => path === page) &&
            !this.workouts.activeWorkout() &&
            !this.undo.offer()
        );
    }

    private lookAgain() {
        const now = Date.now();
        if (this.document.visibilityState === 'visible' && now - this.lookedAt >= LOOK_AGAIN_MS) {
            this.lookedAt = now;
            // Offline, say: it looks again later
            this.updates.checkForUpdate().catch(() => undefined);
        }
    }

    private refresh() {
        this.document.location.reload();
    }
}
