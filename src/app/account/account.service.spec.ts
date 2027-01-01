import { DOCUMENT } from '@angular/core';
import { Router } from '@angular/router';
import { UndoService } from '../shared/undo/undo.service';
import { TestBed } from '@angular/core/testing';
import {
    FakeAccountClient,
    fakeAccountClient,
    provideFakeAccountClient,
    sessionFor,
} from '../shared/testing/fake-account-client';
import {
    FakeSyncStarter,
    fakeSyncStarter,
    provideFakeSyncStarter,
} from '../shared/testing/fake-sync';
import type { Mock } from 'vitest';
import { SIGN_IN_SHEET, SignInSheet } from '../shared/native/sign-in-sheet';
import { finishAppSignIn } from './app-sign-in';
import { AUTH_STORAGE_KEY } from '../shared/state/auth-storage-key';
import { MembershipService } from './membership.service';
import { AccountService, SIGN_OUT_WAIT_MS, SYNC_BEFORE_SIGN_OUT_MS } from './account.service';

describe('AccountService', () => {
    let client: FakeAccountClient;
    let sync: FakeSyncStarter;

    // A signed-in fake keeps its session in localStorage, as Supabase does
    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    function start(signedInAs: string | null = null, { offline = false } = {}) {
        client = fakeAccountClient(signedInAs, { offline });
        sync = fakeSyncStarter();
        TestBed.configureTestingModule({
            providers: [provideFakeAccountClient(client), provideFakeSyncStarter(sync)],
        });
        return TestBed.inject(AccountService);
    }

    // Lets the client's promises settle
    const settled = () => new Promise((resolve) => setTimeout(resolve));

    it("is signed out at once with no account on this device, without loading Supabase's code", async () => {
        const account = start();
        expect(account.state()).toEqual({ status: 'signed-out' });

        await settled();

        expect(client.auth.onAuthStateChange).not.toHaveBeenCalled();
    });

    it('loads it once the sign-in form is used, still signed out', async () => {
        const account = start();
        account.prepare();
        await settled();

        expect(client.auth.onAuthStateChange).toHaveBeenCalled();
        expect(account.state()).toEqual({ status: 'signed-out' });
    });

    it('loads it at once for a sign-in coming back in the address', async () => {
        const before = location.href;
        history.replaceState(null, '', '/account#access_token=abc&refresh_token=def');
        try {
            start();
            await settled();
            expect(client.auth.onAuthStateChange).toHaveBeenCalled();
        } finally {
            history.replaceState(null, '', before);
        }
    });

    it('starts sync once signed in, and not before', async () => {
        const account = start();
        account.prepare();
        await settled();
        expect(sync.start).not.toHaveBeenCalled();

        client.change(sessionFor('me@example.com'));
        expect(sync.start).toHaveBeenCalled();
    });

    it('is signed in with a session, and follows the client when it changes', async () => {
        const account = start('me@example.com');
        // Its session saved here, so it's looked for
        expect(account.state()).toEqual({ status: 'loading' });
        await settled();
        expect(account.state()).toEqual({ status: 'signed-in', email: 'me@example.com' });

        client.change(null);
        expect(account.state()).toEqual({ status: 'signed-out' });
        client.change(sessionFor('other@example.com'));
        expect(account.state()).toEqual({ status: 'signed-in', email: 'other@example.com' });
    });

    it("is signed out if the client can't load, e.g. offline", async () => {
        // With an account saved here, so it's loaded at once
        localStorage.setItem(AUTH_STORAGE_KEY, '{}');
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: (await import('./account-client')).ACCOUNT_CLIENT,
                    useValue: () => Promise.reject(new Error('offline')),
                },
            ],
        });
        const account = TestBed.inject(AccountService);
        await settled();

        expect(account.state()).toEqual({ status: 'signed-out' });
        expect(await account.sendCode('me@example.com')).toEqual({ status: 'failed' });
    });

    it('goes Home once signed in, saying who in the bar there', async () => {
        const account = start('me@example.com');
        await settled();
        const router = TestBed.inject(Router);
        const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

        await account.goHomeSignedIn(router);

        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
        expect(TestBed.inject(UndoService).offer()?.message).toBe('Signed in as me@example.com');
    });

    describe('signInWith (SYN-7)', () => {
        it('goes to Google or Apple, to come back to the Account tab', async () => {
            const account = start();

            expect(await account.signInWith('google', () => {})).toBe(true);
            expect(await account.signInWith('apple', () => {})).toBe(true);

            expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({
                provider: 'google',
                options: { redirectTo: `${location.origin}/account` },
            });
            expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({
                provider: 'apple',
                options: { redirectTo: `${location.origin}/account` },
            });
        });

        it("says when it couldn't start", async () => {
            const account = start();
            client.auth.signInWithOAuth.mockResolvedValueOnce({ data: {}, error: { status: 400 } });
            client.auth.signInWithOAuth.mockRejectedValueOnce(new Error('network'));

            expect(await account.signInWith('google', () => {})).toBe(false);
            expect(await account.signInWith('apple', () => {})).toBe(false);
        });
    });

    describe('signing in with Google in the iPhone and Android apps', () => {
        const back = 'com.loopworkouts.app://account';
        let sheet: { open: Mock<SignInSheet['open']>; close: Mock<SignInSheet['close']> };

        function startInApp() {
            sheet = { open: vi.fn(async () => {}), close: vi.fn(async () => {}) };
            TestBed.configureTestingModule({
                providers: [{ provide: SIGN_IN_SHEET, useValue: sheet }],
            });
            const account = start();
            const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
            navigate.mockResolvedValue(true);
            return { account, navigate };
        }
        const comeBack = (url: string) => TestBed.runInInjectionContext(() => finishAppSignIn(url));

        it("opens Google in a sheet, to come back by the app's link", async () => {
            const { account } = startInApp();
            const closed = vi.fn();

            expect(await account.signInWith('google', closed)).toBe(true);

            expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({
                provider: 'google',
                options: { redirectTo: back, skipBrowserRedirect: true },
            });
            expect(sheet.open).toHaveBeenCalledWith('https://accounts.example.com/sign-in', closed);
        });

        it("says when the sheet couldn't open", async () => {
            const { account } = startInApp();
            sheet.open.mockRejectedValueOnce(new Error('no browser'));

            expect(await account.signInWith('google', () => {})).toBe(false);
        });

        it('closes the sheet, signs in with the code and goes Home', async () => {
            const { account, navigate } = startInApp();

            await comeBack(`${back}?code=abc`);

            expect(sheet.close).toHaveBeenCalled();
            expect(client.auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
            expect(account.state()).toEqual({ status: 'signed-in', email: 'google@example.com' });
            expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
        });

        it("says on the You tab when it didn't finish", async () => {
            const { account, navigate } = startInApp();

            await comeBack(`${back}?error=access_denied`);

            expect(client.auth.exchangeCodeForSession).not.toHaveBeenCalled();
            expect(account.signInProblem()).toContain("didn't finish");
            expect(navigate).toHaveBeenCalledWith('/account');

            account.signInProblem.set(null);
            client.auth.exchangeCodeForSession.mockResolvedValueOnce({
                data: {},
                error: { status: 400 },
            });
            await comeBack(`${back}?code=used`);

            expect(account.signInProblem()).toContain("didn't finish");
        });

        it('leaves any other link alone', async () => {
            const { navigate } = startInApp();

            await comeBack('com.loopworkouts.app://elsewhere?code=abc');

            expect(sheet.close).not.toHaveBeenCalled();
            expect(navigate).not.toHaveBeenCalled();
        });
    });

    describe('sendCode', () => {
        it('emails a code, with no link, making the account if it is new', async () => {
            const account = start();

            expect(await account.sendCode('me@example.com')).toEqual({ status: 'sent' });

            expect(client.auth.signInWithOtp).toHaveBeenCalledWith({
                email: 'me@example.com',
                options: { shouldCreateUser: true },
            });
        });

        it('says when too many have been sent, with how long to wait if told, and when it failed', async () => {
            const account = start();
            client.auth.signInWithOtp.mockResolvedValueOnce({
                data: {},
                error: {
                    status: 429,
                    message: 'For security purposes, you can only request this after 42 seconds.',
                },
            });
            client.auth.signInWithOtp.mockResolvedValueOnce({
                data: {},
                error: { status: 429, message: 'email rate limit exceeded' },
            });
            client.auth.signInWithOtp.mockResolvedValueOnce({ data: {}, error: { status: 500 } });
            client.auth.signInWithOtp.mockRejectedValueOnce(new Error('network'));

            expect(await account.sendCode('me@example.com')).toEqual({
                status: 'too-many',
                wait: 42,
            });
            expect(await account.sendCode('me@example.com')).toEqual({
                status: 'too-many',
                wait: null,
            });
            expect(await account.sendCode('me@example.com')).toEqual({ status: 'failed' });
            expect(await account.sendCode('me@example.com')).toEqual({ status: 'failed' });
        });
    });

    it('signs in with the code from the email, or says it did not work', async () => {
        const account = start();

        expect(await account.enterCode('me@example.com', '123456')).toBe(true);
        expect(client.auth.verifyOtp).toHaveBeenCalledWith({
            email: 'me@example.com',
            token: '123456',
            type: 'email',
        });
        expect(account.state()).toEqual({ status: 'signed-in', email: 'me@example.com' });

        client.auth.verifyOtp.mockResolvedValueOnce({ data: {}, error: { status: 403 } });
        expect(await account.enterCode('me@example.com', '000000')).toBe(false);
    });

    it('signs only this device out', async () => {
        const account = start('me@example.com');
        await settled();

        expect(await account.signOut()).toBe(true);

        expect(client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
        expect(account.state()).toEqual({ status: 'signed-out' });
    });

    it("takes a sync before signing out that doesn't finish as not done", async () => {
        const account = start('me@example.com');
        await settled();
        sync.syncAll.mockReturnValueOnce(new Promise(() => undefined));
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        try {
            const synced = account.syncAll();
            await vi.advanceTimersByTimeAsync(SYNC_BEFORE_SIGN_OUT_MS);

            expect(await synced).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    it("doesn't wait for ever on Supabase's server to sign out", async () => {
        const account = start('me@example.com');
        await settled();
        // Its /logout request never answered
        client.auth.signOut.mockReturnValueOnce(new Promise(() => undefined));
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        try {
            const signedOut = account.signOut();
            await vi.advanceTimersByTimeAsync(SIGN_OUT_WAIT_MS);

            expect(await signedOut).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    describe('the membership remembered here (MEM-2)', () => {
        const member = { until: null };
        const current = () => TestBed.inject(MembershipService).current();

        beforeEach(() =>
            localStorage.setItem(
                'membership',
                JSON.stringify({ account: 'user-me@example.com', membership: member })
            )
        );

        it("stays while the sign-in can't be renewed, offline", async () => {
            const account = start(null, { offline: true });
            await settled();
            expect(account.state()).toEqual({ status: 'signed-out' });
            expect(current()).toEqual(member);
        });

        it('goes once the sign-in has', async () => {
            start(null, { offline: true });
            await settled();
            // Turned down by the server, back online, so Supabase removes it
            client.change(null);
            expect(current()).toBeUndefined();
            expect(localStorage.getItem('membership')).toBeNull();
        });

        it('goes with no sign-in here as the app opens', async () => {
            start();
            expect(current()).toBeUndefined();
            expect(localStorage.getItem('membership')).toBeNull();
        });
    });

    describe('deleteAccount', () => {
        it('deletes the account on the server, then signs this device out', async () => {
            const account = start('me@example.com');
            await settled();

            expect(await account.deleteAccount()).toBe(true);

            expect(client.rpc).toHaveBeenCalledWith('delete_my_account');
            expect(client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
            expect(account.state()).toEqual({ status: 'signed-out' });
        });

        it("stays signed in when the account couldn't be deleted", async () => {
            const account = start('me@example.com');
            await settled();
            client.rpc.mockResolvedValueOnce({ data: null, error: { message: 'failed' } });

            expect(await account.deleteAccount()).toBe(false);

            expect(client.auth.signOut).not.toHaveBeenCalled();
            expect(account.state().status).toBe('signed-in');
        });
    });

    describe('looking up the membership again (MEM-7)', () => {
        afterEach(() => vi.useRealTimers());
        const lookUps = () => client.rpc.mock.calls.filter(([fn]) => fn === 'my_membership').length;

        it('does on coming back to the app, at most once an hour', async () => {
            vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1, 9) });
            start('me@example.com');
            await settled();
            expect(lookUps()).toBe(1);
            const comeBack = async () => {
                document.dispatchEvent(new Event('visibilitychange'));
                await settled();
            };

            await comeBack();
            expect(lookUps()).toBe(1);
            vi.setSystemTime(new Date(2027, 0, 1, 10));
            await comeBack();
            await comeBack();
            expect(lookUps()).toBe(2);
        });

        it("says whether it could be told: not with an account that can't be reached", async () => {
            expect(await start().checkMembership()).toBe(true);

            TestBed.resetTestingModule();
            expect(await start(null, { offline: true }).checkMembership()).toBe(false);

            TestBed.resetTestingModule();
            expect(await start('me@example.com').checkMembership()).toBe(true);
            client.rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
            expect(await TestBed.inject(AccountService).checkMembership()).toBe(false);
        });
    });

    describe('a sign-in that came back with an error', () => {
        function startAt(hash: string, search = '') {
            const replaceState = vi.fn();
            client = fakeAccountClient();
            TestBed.configureTestingModule({
                providers: [
                    provideFakeAccountClient(client),
                    provideFakeSyncStarter(),
                    {
                        provide: DOCUMENT,
                        useValue: {
                            location: { hash, search, pathname: '/account', origin: 'https://x' },
                            defaultView: { history: { replaceState } },
                            addEventListener: () => undefined,
                            removeEventListener: () => undefined,
                        },
                    },
                ],
            });
            return { account: TestBed.inject(AccountService), replaceState };
        }

        it('says so, and takes why out of the address', () => {
            const { account, replaceState } = startAt(
                '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'
            );

            expect(account.signInProblem()).toBe(
                "Signing in didn't finish. Try again, or sign in another way."
            );
            expect(replaceState).toHaveBeenCalledWith(null, '', '/account');
        });

        it("says when signing in with Google or Apple didn't finish", () => {
            const { account, replaceState } = startAt(
                '',
                '?error=access_denied&error_description=The+user+cancelled'
            );

            expect(account.signInProblem()).toBe(
                "Signing in didn't finish. Try again, or sign in another way."
            );
            expect(replaceState).toHaveBeenCalledWith(null, '', '/account');
        });

        it('says nothing for an address without a problem', () => {
            const { account, replaceState } = startAt('#access_token=abc');

            expect(account.signInProblem()).toBeNull();
            expect(replaceState).not.toHaveBeenCalled();
        });
    });
});
