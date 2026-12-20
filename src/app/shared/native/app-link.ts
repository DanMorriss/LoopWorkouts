import { isNativeApp } from './native-app';

/**
 * Calls `then` with each link that opens the app (its own `com.loopworkouts.app://…`), the one
 * that started it included, only in the iPhone and Android apps. Listens for as long as the
 * app runs.
 */
export function onAppLink(then: (url: string) => void) {
    if (isNativeApp()) {
        void import('@capacitor/app').then(({ App }) =>
            App.addListener('appUrlOpen', ({ url }) => then(url))
        );
    }
}
