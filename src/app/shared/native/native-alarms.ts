import { InjectionToken } from '@angular/core';
import { nativePlatform } from './native-app';

/** One alarm for the iPhone app to sound (`Alarm` in `ios/App/App/AlarmPlayer.swift`). */
export interface NativeAlarm {
    /** When it sounds, in ms since the epoch. */
    at: number;
    /** Its notes, as AlarmService plays them on the web; none to only vibrate. */
    notes: readonly { frequency: number; offset: number; length: number }[];
    volume: number;
    /** Ms on, off, on and so on, as `navigator.vibrate` takes it; empty for none. */
    vibration: readonly number[];
}

/** The iPhone app's own alarm player. */
export interface NativeAlarms {
    /** Replaces whatever was booked with these; one that's sounding plays out. */
    schedule(alarms: NativeAlarm[]): Promise<void>;
    /** Silences everything booked, and the alarm sounding. */
    cancel(): Promise<void>;
    /** Plays one now, e.g. to try it in Settings. */
    play(alarm: NativeAlarm): Promise<void>;
}

interface AlarmPlayerPlugin {
    schedule(options: { alarms: NativeAlarm[] }): Promise<void>;
    cancel(): Promise<void>;
    play(options: { alarm: NativeAlarm }): Promise<void>;
}

/**
 * The player in the iPhone app, which goes on sounding the alarms with the screen locked, as
 * iOS stops the web page's sound then (ALM-2); null elsewhere, where AlarmService plays them
 * with Web Audio. Capacitor's code to reach it loads the first time it's used.
 */
export const NATIVE_ALARMS = new InjectionToken<NativeAlarms | null>('NATIVE_ALARMS', {
    providedIn: 'root',
    factory: () => {
        if (nativePlatform() !== 'ios') {
            return null;
        }
        // Kept in an object: Capacitor's plugin answers to any name, then() included, so a
        // promise of the plugin itself would wait on it as if it were a promise, for ever
        let plugin: Promise<{ player: AlarmPlayerPlugin }> | undefined;
        const loaded = () =>
            (plugin ??= import('@capacitor/core').then(({ registerPlugin }) => ({
                player: registerPlugin<AlarmPlayerPlugin>('AlarmPlayer'),
            })));
        return {
            schedule: async (alarms) => (await loaded()).player.schedule({ alarms }),
            cancel: async () => (await loaded()).player.cancel(),
            play: async (alarm) => (await loaded()).player.play({ alarm }),
        };
    },
});
