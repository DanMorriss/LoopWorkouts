import { computed, DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import { Router } from '@angular/router';
import { SyncStarter } from '../sync/sync-starter.service';
import { onComingBack } from '../shared/on-coming-back';
import { UndoService } from '../shared/undo/undo.service';
import {
    AccountClient,
    ACCOUNT_CLIENT,
    APP_SIGN_IN_URL,
    SIGN_IN_PATH,
    SignInProvider,
} from './account-client';
import { SIGN_IN_SHEET } from '../shared/native/sign-in-sheet';
import { AUTH_STORAGE_KEY } from '../shared/state/auth-storage-key';
import { hasSignInTokens } from './sign-in-landing';
import { ConsentService } from './consent.service';
import { MembershipService, RedeemResult } from './membership.service';
import { takeSignInReturn } from './sign-in-return';
import { AppStoreCheck, AppStoreService } from './app-store.service';
import { SettingsStore } from '../shared/state/settings-store.service';

export type AccountState =
    | { status: 'loading' }
    | { status: 'signed-out' }
    | { status: 'signed-in'; email: string };

/**
 * Whether the sign-in email was sent. Too many: Supabase won't send another yet, and `wait` is
 * how many seconds until it will, when it says (one address can have one a minute), or null
 * (the project's emails for the hour are used up, say).
 */
export type SendResult =
    | { status: 'sent' }
    | { status: 'too-many'; wait: number | null }
    | { status: 'failed' };

export { SIGN_IN_PATH };

/**
 * How long signing out waits for Supabase, which asks its server to end the sign-in first
 * (`/logout`, even for this device alone) and would otherwise wait on it for ever.
 */
export const SIGN_OUT_WAIT_MS = 5000;

/**
 * How long the sync before signing out may take before it's taken as not done, so signing
 * out asks before losing what's here rather than waiting on it for ever.
 */
export const SYNC_BEFORE_SIGN_OUT_MS = 10_000;

/** How long looking up the membership may take before it's taken as not reached. */
export const CHECK_MEMBERSHIP_MS = 8000;

/** How long after looking up the membership coming back to the app looks again. */
const MEMBERSHIP_AGAIN_MS = 60 * 60 * 1000;

const SIGN_IN_UNFINISHED = "Signing in didn't finish. Try again, or sign in another way.";

/** What `promise` gives, or `otherwise` if it hasn't settled within `ms` or fails. */
function within<T>(promise: Promise<T>, ms: number, otherwise: T): Promise<T> {
    return Promise.race([
        promise.catch(() => otherwise),
        new Promise<T>((resolve) => setTimeout(() => resolve(otherwise), ms)),
    ]);
}

/**
 * Signing in to an account (SYN-3), by a 6-digit code emailed and typed in the app, or with
 * Google or Apple (SYN-7); signing out and deleting the account (SYN-8). Signing out and deleting leave this device's data as
 * it is. Supabase's code loads only once it's needed: at once if there's an account on this
 * device, or a sign-in coming back in the address, and otherwise when signing in.
 */
@Service()
export class AccountService {
    private readonly makeClient = inject(ACCOUNT_CLIENT);
    private readonly document = inject(DOCUMENT);
    private readonly sync = inject(SyncStarter);
    private readonly undo = inject(UndoService);
    private readonly consent = inject(ConsentService);
    private readonly membership = inject(MembershipService);
    private readonly appStore = inject(AppStoreService);
    private readonly settings = inject(SettingsStore);
    /** Where Google and Apple open in the iPhone and Android apps; null in a browser. */
    private readonly sheet = inject(SIGN_IN_SHEET);
    /** The account whose consents (SYN-10) and membership have been looked up, once signed in. */
    private lookedUp: string | null = null;
    private client: Promise<AccountClient> | null = null;

    private readonly _state = signal<AccountState>({ status: 'loading' });
    readonly state = this._state.asReadonly();
    /** The email signed in with, or empty when no one is. */
    readonly email = computed(() => {
        const state = this._state();
        return state.status === 'signed-in' ? state.email : '';
    });

    /** Why signing in with Google or Apple didn't finish, coming back to the app, or null. */
    readonly signInProblem = signal<string | null>(null);

    constructor() {
        this.signInProblem.set(this.takeSignInProblem());
        if (this.mightBeSignedIn()) {
            void this.connect().catch(() => undefined);
        } else {
            // No account on this device, and none coming back in the address: signed out,
            // without loading Supabase's code (59 KiB) until something needs it, so a first
            // visit's welcome screen doesn't wait on it
            void this.appStore.follow(null);
            this.membership.signedOut();
            this._state.set({ status: 'signed-out' });
        }
        // It may have renewed, or ended, since the app was opened
        onComingBack(this.document, inject(DestroyRef), MEMBERSHIP_AGAIN_MS, () => {
            if (this._state().status === 'signed-in') {
                void this.checkMembership();
            }
        });
    }

    /**
     * Looks up again whether they have a membership, giving whether that could be told: not
     * with an account that can't be reached. Signed out, there's only Apple's to know of.
     */
    checkMembership(): Promise<boolean> {
        return within(this.lookAgain(), CHECK_MEMBERSHIP_MS, false);
    }

    /**
     * Looks everywhere for a membership to start a workout with (MEM-7), `MembershipService`
     * having it if it's found: as `checkMembership()`, then, in the iPhone app and still with
     * none, the App Store's side too. Gives what that came to, in the same time at most.
     */
    checkToStart(): Promise<AppStoreCheck> {
        const look = async (): Promise<AppStoreCheck> => {
            const known = await this.lookAgain().catch(() => false);
            if (this.membership.isMember()) {
                return 'none';
            }
            // Asked even if the account couldn't be: Apple's may be the one they have
            const apple = await this.appStore.check();
            return known ? apple : 'unchecked';
        };
        return within(look(), CHECK_MEMBERSHIP_MS, 'unchecked');
    }

    private async lookAgain(): Promise<boolean> {
        await this.appStore.settled();
        if (!this.mightBeSignedIn()) {
            return true;
        }
        const client = await this.connect();
        const { data } = await client.auth.getSession();
        const user = data.session?.user.id;
        return !!user && (await this.membership.signedIn(client, user));
    }

    /**
     * Loads Supabase's code ahead of signing in, e.g. once the sign-in form's being filled in,
     * so sending the code doesn't wait on it.
     */
    prepare() {
        void this.connect().catch(() => undefined);
    }

    /** Whether there's a session to look for: Supabase's, saved here, or a sign-in's tokens. */
    private mightBeSignedIn(): boolean {
        try {
            if (localStorage.getItem(AUTH_STORAGE_KEY) !== null) {
                return true;
            }
        } catch {
            // Storage blocked: nothing can have been saved there
        }
        return hasSignInTokens(this.document.location);
    }

    /** Supabase's client, loaded the first time, then listened to for signing in and out. */
    private connect(): Promise<AccountClient> {
        this.client ??= this.makeClient().then(
            (client) => {
                this.listen(client);
                return client;
            },
            (error: unknown) => {
                // Offline with the code not loaded yet, say: as if signed out, until it's back
                this.client = null;
                if (this._state().status === 'loading') {
                    void this.appStore.follow(undefined);
                    this._state.set({ status: 'signed-out' });
                }
                throw error;
            }
        );
        return this.client;
    }

    private listen(client: AccountClient) {
        client.auth.onAuthStateChange((_event, session) => this.show(client, session));
        client.auth.getSession().then(
            ({ data }) => {
                // Unless a sign-in or out has been heard since, which is newer
                if (this._state().status === 'loading') {
                    this.show(client, data.session);
                }
            },
            () => {
                if (this._state().status === 'loading') {
                    this._state.set({ status: 'signed-out' });
                }
            }
        );
    }

    private show(client: AccountClient, session: Session | null) {
        if (session) {
            this.sync.start();
        }
        this.lookUp(client, session);
        // With no session but one still saved here, it's only offline: whose purchases these
        // are hasn't changed
        void this.appStore.follow(
            session?.user.id ?? (this.mightBeSignedIn() ? undefined : null),
            () => this.membership.boughtFromApple(client)
        );
        this._state.set(
            session
                ? { status: 'signed-in', email: session.user.email ?? '' }
                : { status: 'signed-out' }
        );
    }

    /**
     * Once each account's signed in, looks up its consents (SYN-10, CAL-6) and membership
     * (MEM-2). Not waited on: Supabase's listener waiting on its own client would never finish.
     * Once out, the membership's forgotten, but not with a session still saved here: Supabase
     * gives none when it's too old to use and can't be renewed, offline.
     */
    private lookUp(client: AccountClient, session: Session | null) {
        const user = session?.user.id ?? null;
        if (user === null && !this.mightBeSignedIn()) {
            this.membership.signedOut();
        }
        if (user === this.lookedUp) {
            return;
        }
        this.lookedUp = user;
        if (user === null) {
            this.consent.signedOut();
        } else {
            void this.consent.signedIn(client);
            void this.membership.signedIn(client, user);
        }
    }

    /**
     * Agreed, signed in, to keeping notes that may mention health with the account (SYN-10),
     * or withdrawn, which deletes them there. Gives whether it was saved.
     */
    async keepNotes(keep: boolean): Promise<boolean> {
        try {
            const client = await this.connect();
            return await (keep ? this.consent.give(client) : this.consent.withdraw(client));
        } catch {
            return false;
        }
    }

    /** Uses a code that gives a free membership (MEM-1), signed in. */
    async redeemCode(code: string): Promise<RedeemResult> {
        try {
            return await this.membership.redeem(await this.connect(), code);
        } catch {
            return 'failed';
        }
    }

    /**
     * Emails a code to sign in with, making the account if it's new. The email carries only
     * the code (`supabase/email-templates/`), so signing in never leaves the app.
     */
    async sendCode(email: string): Promise<SendResult> {
        try {
            const client = await this.connect();
            const { error } = await client.auth.signInWithOtp({
                email,
                options: { shouldCreateUser: true },
            });
            if (!error) {
                return { status: 'sent' };
            }
            if (error.status !== 429) {
                return { status: 'failed' };
            }
            // "For security purposes, you can only request this after 42 seconds."
            const wait = /after (\d+) seconds?/.exec(error.message)?.[1];
            return { status: 'too-many', wait: wait ? Number(wait) : null };
        } catch {
            return { status: 'failed' };
        }
    }

    /**
     * Goes to Google or Apple to sign in, which come back to the You tab signed in (the
     * account's tokens in the address). An account with the same
     * email, made by email or the other, is the same account. Gives false if it couldn't
     * start (offline, say); otherwise the page is on its way there. In the iPhone and Android
     * apps, it opens in a sheet over the app and comes back through `finishSignIn()`;
     * `closed` is called when the sheet goes, signed in or not.
     */
    async signInWith(provider: SignInProvider, closed: () => void): Promise<boolean> {
        try {
            const client = await this.connect();
            if (this.sheet) {
                const { data, error } = await client.auth.signInWithOAuth({
                    provider,
                    options: { redirectTo: APP_SIGN_IN_URL, skipBrowserRedirect: true },
                });
                if (error || !data.url) {
                    return false;
                }
                await this.sheet.open(data.url, closed);
                return true;
            }
            const { error } = await client.auth.signInWithOAuth({
                provider,
                options: { redirectTo: this.document.location.origin + SIGN_IN_PATH },
            });
            return !error;
        } catch {
            return false;
        }
    }

    /**
     * Finishes signing in with Google or Apple in the iPhone and Android apps, from the link
     * that came back (APP_SIGN_IN_URL), giving whether it worked. If not, `signInProblem`
     * says so.
     */
    async finishSignIn(url: string): Promise<boolean> {
        await this.sheet?.close();
        const code = new URL(url).searchParams.get('code');
        try {
            if (code) {
                const client = await this.connect();
                const { error } = await client.auth.exchangeCodeForSession(code);
                if (!error) {
                    return true;
                }
            }
        } catch {
            // Offline, say: as below
        }
        this.signInProblem.set(SIGN_IN_UNFINISHED);
        return false;
    }

    /** Signs in with the code from the email, giving whether it worked. */
    async enterCode(email: string, code: string): Promise<boolean> {
        try {
            const client = await this.connect();
            const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
            return !error;
        } catch {
            return false;
        }
    }

    /**
     * Syncs, then gives whether everything on this device has been sent to the account:
     * signing out removes it from the device, so anything unsent would be lost. Not done if
     * it takes over SYNC_BEFORE_SIGN_OUT_MS, so signing out asks rather than waits.
     */
    syncAll(): Promise<boolean> {
        return within(this.sync.syncAll(), SYNC_BEFORE_SIGN_OUT_MS, false);
    }

    /**
     * On to Home once signed in, wherever it was started (or back to a page that asked for
     * it: see `returnAfterSignIn()`), saying who's signed in in the bar
     * there, read out as it shows.
     */
    async goHomeSignedIn(router: Router) {
        await router.navigateByUrl(takeSignInReturn(), { replaceUrl: true });
        const state = this._state();
        this.undo.notify(
            state.status === 'signed-in' && state.email
                ? `Signed in as ${state.email}`
                : 'Signed in'
        );
    }

    /**
     * Signs this device out. Gives whether it worked. A body weight kept with the account
     * (CAL-6) goes from the device, as the account's name does: the device is cleared either
     * way.
     */
    async signOut(): Promise<boolean> {
        this.sync.leaving = true;
        this.forgetKeptBodyWeight();
        try {
            return await this.endSignIn(await this.connect());
        } catch {
            return false;
        }
    }

    /**
     * Ends this device's sign-in with Supabase, giving whether it did, but not waiting longer
     * than SIGN_OUT_WAIT_MS for its server to answer: the device is cleared next, which takes
     * the sign-in with it, so it's signed out here either way.
     */
    private endSignIn(client: AccountClient): Promise<boolean> {
        return within(
            client.auth.signOut({ scope: 'local' }).then(({ error }) => !error),
            SIGN_OUT_WAIT_MS,
            false
        );
    }

    /**
     * Deletes the account and everything of it on the server, then signs this device out,
     * keeping its data. Gives whether the account was deleted.
     */
    async deleteAccount(): Promise<boolean> {
        this.sync.leaving = true;
        try {
            const client = await this.connect();
            const { error } = await client.rpc('delete_my_account');
            if (error) {
                this.sync.leaving = false;
                return false;
            }
            this.forgetKeptBodyWeight();
            await this.endSignIn(client);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Agreed on Profile, signed in, to keeping the body weight with the account (CAL-6), or
     * withdrawn, which deletes it there. Gives whether it was saved.
     */
    async keepBodyWeight(keep: boolean): Promise<boolean> {
        try {
            const client = await this.connect();
            return await (keep
                ? this.consent.giveWeight(client)
                : this.consent.withdrawWeight(client));
        } catch {
            return false;
        }
    }

    /** Leaving an account that kept the body weight: it was the account's. */
    private forgetKeptBodyWeight() {
        if (this.consent.weightGiven()) {
            this.settings.forgetBodyWeight();
        }
    }

    /**
     * A sign-in that didn't work comes back with why in the address, e.g.
     * `#error=access_denied`: Google or Apple turned down or cancelled (or an old email's
     * link, from before the emails carried only a code). Takes it out of the address, so a
     * refresh doesn't show it again, and says what to do.
     */
    private takeSignInProblem(): string | null {
        const location = this.document.location;
        const params = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
        if (!params.has('error') && !params.has('error_code')) {
            return null;
        }
        this.document.defaultView?.history.replaceState(null, '', location.pathname);
        return SIGN_IN_UNFINISHED;
    }
}
