/** What Capacitor's native shell puts on `window` before the page loads. */
interface CapacitorBridge {
    isNativePlatform?: () => boolean;
}

/**
 * Running in the iPhone or Android app (this app in Capacitor's native shell; see
 * docs/native-apps.md), rather than in a browser. Read from the bridge the shell adds, so the
 * web app's first download doesn't take Capacitor's code to find out.
 */
export function isNativeApp(): boolean {
    const bridge = (globalThis as { Capacitor?: CapacitorBridge }).Capacitor;
    return bridge?.isNativePlatform?.() === true;
}
