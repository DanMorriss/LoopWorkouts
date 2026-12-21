import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { NATIVE_ALARMS } from './native-alarms';

/**
 * Through Capacitor's own code, with the iPhone app's side faked as its shell sets it up: its
 * message handler on `window.webkit`, the plugin's header, and the call across. Capacitor keeps
 * a plugin as first registered, so a test elsewhere that reaches the real player (rather than a
 * fake NATIVE_ALARMS) without faking the app as here breaks this one.
 */
describe('NATIVE_ALARMS in the iPhone app', () => {
    const calls: unknown[][] = [];

    beforeEach(() => {
        const holder = globalThis as Record<string, unknown>;
        const bridge = Capacitor as unknown as Record<string, unknown>;
        const before = {
            webkit: holder['webkit'],
            capacitor: holder['Capacitor'],
            headers: bridge['PluginHeaders'],
            nativePromise: bridge['nativePromise'],
        };
        const methods = ['schedule', 'cancel', 'play'].map((name) => ({ name, rtype: 'promise' }));
        holder['webkit'] = { messageHandlers: { bridge: {} } };
        holder['Capacitor'] = Capacitor;
        bridge['PluginHeaders'] = [{ name: 'AlarmPlayer', methods }];
        bridge['nativePromise'] = async (...args: unknown[]) => {
            calls.push(args);
        };
        onTestFinished(() => {
            holder['webkit'] = before.webkit;
            holder['Capacitor'] = before.capacitor;
            bridge['PluginHeaders'] = before.headers;
            bridge['nativePromise'] = before.nativePromise;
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
