import { onAppPause } from './app-pause';
import { canVibrate, tick, vibrate } from './haptics';
import { isNativeApp, nativePlatform } from './native-app';

/** Pretends to be in the app, as Capacitor's shell says it is, until the test ends. */
function inTheApp(platform = 'ios') {
    const holder = globalThis as { Capacitor?: unknown };
    const before = holder.Capacitor;
    holder.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform };
    onTestFinished(() => {
        holder.Capacitor = before;
    });
}

describe('isNativeApp', () => {
    it('is false in a browser', () => {
        expect(isNativeApp()).toBe(false);
    });

    it("is true when Capacitor's shell says it's native", () => {
        inTheApp();

        expect(isNativeApp()).toBe(true);
    });

    it('says which app, and none in a browser', () => {
        expect(nativePlatform()).toBeNull();
        inTheApp('android');
        expect(nativePlatform()).toBe('android');
    });
});

describe('in a browser', () => {
    it('vibrates with the browser, in the pattern given', () => {
        const buzz = vi.spyOn(navigator, 'vibrate').mockReturnValue(true);

        vibrate([150, 100, 150]);
        tick(8);

        expect(buzz.mock.calls).toEqual([[[150, 100, 150]], [8]]);
        expect(canVibrate()).toBe('vibrate' in navigator);
    });

    it('listens for nothing on going to the background', () => {
        const stop = onAppPause(() => {
            throw new Error('Not in the app');
        });

        expect(() => stop()).not.toThrow();
    });
});

describe('in the app', () => {
    it("can always vibrate, and doesn't use the browser's vibrate", () => {
        inTheApp();
        const buzz = vi.spyOn(navigator, 'vibrate').mockReturnValue(true);

        expect(canVibrate()).toBe(true);
        tick(8);

        expect(buzz).not.toHaveBeenCalled();
    });
});
