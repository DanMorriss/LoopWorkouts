import { inject, Service } from '@angular/core';
import { SettingsStore } from '../state/settings-store.service';
import { tick, turnTick } from './haptics';
import { isNativeApp } from './native-app';

/**
 * The light taps under a finger as controls move (SET-9), as an iPhone's own have: a tick for
 * each number a wheel turns past, and a tap as a switch, a picker or the tabs change. Only in
 * the iPhone and Android apps, and only with Haptics on in Settings. Each phase's buzz is
 * apart: that's Vibration (AlarmService).
 */
@Service()
export class HapticFeedback {
    private readonly settings = inject(SettingsStore);
    /** Whether there's anything to feel here, to have a setting for. */
    readonly supported = isNativeApp();

    /** Whether it's on, for what costs something to work out first. */
    get on(): boolean {
        return this.supported && this.settings.haptics();
    }

    /** A switch, a picker or a tab has changed. */
    tap() {
        if (this.on) {
            tick(8);
        }
    }

    /** A wheel has turned on to another number. */
    turn() {
        if (this.on) {
            turnTick();
        }
    }

    /**
     * A gesture has crossed the point where letting go does something: a buzz of `ms` in a
     * browser that can, where there's no setting for it.
     */
    crossed(ms: number) {
        if (this.on || !this.supported) {
            tick(ms);
        }
    }
}
