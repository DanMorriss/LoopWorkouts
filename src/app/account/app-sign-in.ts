import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AccountService } from './account.service';
import { APP_SIGN_IN_URL, SIGN_IN_PATH } from './account-client';

/**
 * A sign-in with Google or Apple coming back to the iPhone or Android app, by the app's own
 * link: signed in, on to Today; if not, to the You tab, which says so. Any other link is left
 * alone. Call it in an injection context.
 */
export async function finishAppSignIn(url: string) {
    if (url.split(/[?#]/)[0] !== APP_SIGN_IN_URL) {
        return;
    }
    const account = inject(AccountService);
    const router = inject(Router);
    if (await account.finishSignIn(url)) {
        await account.goHomeSignedIn(router);
    } else {
        await router.navigateByUrl(SIGN_IN_PATH);
    }
}
