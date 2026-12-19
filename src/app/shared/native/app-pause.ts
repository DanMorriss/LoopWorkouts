import { isNativeApp } from './native-app';

/**
 * Calls `then` each time the app goes to the background (another app opened, or the phone
 * locked), only in the iPhone and Android apps. There, `pagehide` may never come: a phone
 * closes an app in the background without telling it. Gives a function that stops listening.
 */
export function onAppPause(then: () => void): () => void {
    if (!isNativeApp()) {
        return () => undefined;
    }
    let stopped = false;
    let remove: (() => Promise<void>) | undefined;
    void import('@capacitor/app')
        .then(({ App }) => App.addListener('pause', then))
        .then((handle) => {
            remove = () => handle.remove();
            if (stopped) {
                void remove();
            }
        });
    return () => {
        stopped = true;
        void remove?.();
    };
}
