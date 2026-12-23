import { TestBed } from '@angular/core/testing';
import { SettingsStore } from '../state/settings-store.service';
import { HapticFeedback } from './haptic-feedback.service';

describe('HapticFeedback', () => {
    /** As in the app or not, which Capacitor's shell says before the page loads. */
    function create(inTheApp: boolean) {
        const holder = globalThis as { Capacitor?: unknown };
        const before = holder.Capacitor;
        holder.Capacitor = { isNativePlatform: () => inTheApp, getPlatform: () => 'ios' };
        onTestFinished(() => {
            holder.Capacitor = before;
        });
        return TestBed.inject(HapticFeedback);
    }

    it('is on in the app, until turned off in settings', () => {
        const haptics = create(true);
        expect(haptics.supported).toBe(true);
        expect(haptics.on).toBe(true);

        TestBed.inject(SettingsStore).update({ haptics: false });
        expect(haptics.on).toBe(false);
    });

    it("leaves a browser's controls still, but not its gestures, as they were", () => {
        const buzz = vi.spyOn(navigator, 'vibrate').mockReturnValue(true);
        const haptics = create(false);
        expect(haptics.on).toBe(false);

        haptics.tap();
        haptics.turn();
        expect(buzz).not.toHaveBeenCalled();

        haptics.crossed(10);
        expect(buzz.mock.calls).toEqual([[10]]);
    });
});
