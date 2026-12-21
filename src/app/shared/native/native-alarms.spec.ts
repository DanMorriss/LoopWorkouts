import { TestBed } from '@angular/core/testing';
import { NATIVE_ALARMS } from './native-alarms';

/**
 * Through Capacitor's own code, with the iPhone app's side faked on `window` as its shell sets it
 * up, before Capacitor first loads (so in a file of its own).
 */
describe('NATIVE_ALARMS in the iPhone app', () => {
    const calls: unknown[][] = [];

    beforeEach(() => {
        const holder = globalThis as Record<string, unknown>;
        const before = [holder['Capacitor'], holder['CapacitorCustomPlatform']];
        const methods = ['schedule', 'cancel', 'play'].map((name) => ({ name, rtype: 'promise' }));
        holder['CapacitorCustomPlatform'] = { name: 'ios' };
        holder['Capacitor'] = {
            isNativePlatform: () => true,
            getPlatform: () => 'ios',
            PluginHeaders: [{ name: 'AlarmPlayer', methods }],
            nativePromise: async (...args: unknown[]) => {
                calls.push(args);
            },
        };
        onTestFinished(() => {
            [holder['Capacitor'], holder['CapacitorCustomPlatform']] = before;
        });
    });

    it("reaches the app's player", async () => {
        const native = TestBed.inject(NATIVE_ALARMS)!;
        const alarm = { at: 1, notes: [], volume: 0.3, vibration: [500] };

        await native.schedule([alarm]);
        await native.play(alarm);
        await native.cancel();

        expect(calls.map(([plugin, method]) => `${plugin}.${method}`)).toEqual([
            'AlarmPlayer.schedule',
            'AlarmPlayer.play',
            'AlarmPlayer.cancel',
        ]);
        expect(calls[0][2]).toEqual({ alarms: [alarm] });
    });
});
