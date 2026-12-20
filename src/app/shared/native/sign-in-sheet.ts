import { InjectionToken } from '@angular/core';
import { isNativeApp } from './native-app';

/** The phone's own browser, in a sheet over the app, for signing in with Google or Apple. */
export interface SignInSheet {
    /** Opens `url`, calling `closed` when the sheet's been closed. */
    open(url: string, closed: () => void): Promise<void>;
    /** Closes the sheet, if it's still open. */
    close(): Promise<void>;
}

/**
 * The sheet in the iPhone and Android apps, and null in a browser, where the page goes to
 * Google itself. Google doesn't let people sign in inside an app's own WebView.
 */
export const SIGN_IN_SHEET = new InjectionToken<SignInSheet | null>('SIGN_IN_SHEET', {
    providedIn: 'root',
    factory: () => (isNativeApp() ? { open, close } : null),
});

async function open(url: string, closed: () => void) {
    const { Browser } = await import('@capacitor/browser');
    // Only the last sheet's closing matters
    await Browser.removeAllListeners();
    await Browser.addListener('browserFinished', closed);
    await Browser.open({ url });
}

async function close() {
    const { Browser } = await import('@capacitor/browser');
    // Android's closes itself as the app comes back, and says it can't be closed
    await Browser.close().catch(() => undefined);
}
