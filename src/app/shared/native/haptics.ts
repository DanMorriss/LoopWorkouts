import { isNativeApp } from './native-app';

/** Capacitor's Haptics plugin, loaded the first time it's needed, only in the app. */
let plugin: Promise<typeof import('@capacitor/haptics')> | undefined;
const haptics = () => (plugin ??= import('@capacitor/haptics'));

/**
 * The phone can buzz: in the app always (an iPhone's WebView has no `navigator.vibrate`, so
 * it's through Capacitor's Haptics), and in a browser where it has `navigator.vibrate` (not
 * on an iPhone).
 */
export function canVibrate(): boolean {
    return isNativeApp() || 'vibrate' in navigator;
}

/**
 * Buzzes in `pattern`, milliseconds on, off, on and so on, as `navigator.vibrate` takes it. In
 * the app each "on" is its own buzz, at its time: an iPhone's is a fixed length whatever's
 * asked, so two close together run into one.
 */
export function vibrate(pattern: readonly number[]) {
    if (!isNativeApp()) {
        navigator.vibrate?.([...pattern]);
        return;
    }
    let at = 0;
    pattern.forEach((length, i) => {
        if (i % 2 === 0) {
            setTimeout(() => {
                void haptics()
                    .then(({ Haptics }) => Haptics.vibrate({ duration: length }))
                    .catch(() => undefined);
            }, at);
        }
        at += length;
    });
}

/**
 * A light tick under the finger, as a gesture crosses a point where letting go would do
 * something. In a browser a buzz of `ms`; in the app the phone's own light tap.
 */
export function tick(ms: number) {
    if (!isNativeApp()) {
        navigator.vibrate?.(ms);
        return;
    }
    void haptics()
        .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
        .catch(() => undefined);
}

/** The phone's readied for a wheel's ticks, once: an iPhone's only tick after that. */
let readied: Promise<void> | undefined;

/** The phone's lightest tick, as a wheel turns past a number, in the app only. */
export function turnTick() {
    void haptics()
        .then(async ({ Haptics }) => {
            await (readied ??= Haptics.selectionStart());
            await Haptics.selectionChanged();
        })
        .catch(() => undefined);
}
