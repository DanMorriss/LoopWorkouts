/** What Capacitor's native shell puts on `window` before the page loads. */
interface CapacitorBridge {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
}

const bridge = () => (globalThis as { Capacitor?: CapacitorBridge }).Capacitor;

/**
 * Running in the iPhone or Android app (this app in Capacitor's native shell; see
 * docs/native-apps.md), rather than in a browser. Read from the bridge the shell adds, so the
 * web app's first download doesn't take Capacitor's code to find out.
 */
export function isNativeApp(): boolean {
    return bridge()?.isNativePlatform?.() === true;
}

/** Which app this is running in: the iPhone's, Android's, or none (a browser). */
export function nativePlatform(): 'ios' | 'android' | null {
    if (!isNativeApp()) {
        return null;
    }
    const platform = bridge()?.getPlatform?.();
    return platform === 'ios' || platform === 'android' ? platform : null;
}
