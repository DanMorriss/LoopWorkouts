const SIGN_IN_RETURN_KEY = 'sign-in-return';

/**
 * Where to go once signed in, if not Today: Google and Apple take the page away and come back
 * to You, so whoever left from a page they'd been sent to is taken back to it. For this tab
 * only; null forgets it.
 */
export function returnAfterSignIn(path: string | null) {
    try {
        if (path === null) {
            sessionStorage.removeItem(SIGN_IN_RETURN_KEY);
        } else {
            sessionStorage.setItem(SIGN_IN_RETURN_KEY, path);
        }
    } catch {
        // Storage blocked: it goes to Today
    }
}

/** Gives where to go once signed in, forgetting it. */
export function takeSignInReturn(): string {
    let path: string | null = null;
    try {
        path = sessionStorage.getItem(SIGN_IN_RETURN_KEY);
    } catch {
        // As above
    }
    returnAfterSignIn(null);
    return path ?? '/home';
}
