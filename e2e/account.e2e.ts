import { axeViolations } from './axe';
import { CreatePage } from './create-page';
import { expect, NOW, run, seed, test, timed, workout } from './fixtures';
import { HistoryPage } from './history-page';
import { AUTH_KEY, FakeSupabase, session, signedIn } from './supabase';
import { WorkoutPage } from './workout-page';
import { PRIVACY_NOTICE_DATE } from '../src/app/legal/notice-date';

// Signing in, sync and the account, with Supabase answered by FakeSupabase (supabase.ts) rather
// than reached (backup-and-sync.md): REG-ACC in docs/regression-tests.md.

const legs = workout('Legs', { steps: [timed(30, 'Squats')] });

/** You → Sign in, and the welcome screen's. */
const signIn = (page: import('@playwright/test').Page) => ({
    email: page.getByRole('textbox', { name: 'Email' }),
    send: page.getByRole('button', { name: 'Email me a code' }),
    /** One field, drawn as six boxes. */
    code: page.getByRole('textbox', { name: 'Code' }),
    submit: page.getByRole('button', { name: 'Sign in', exact: true }),
});

test.describe('signing in by email', () => {
    test.use({ storage: seed.workouts([legs]) });

    test(
        'REG-ACC-01 signing in by email: checks and errors',
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            await supabase.install();
            const form = signIn(page);
            await app.goto('/account');
            await page.getByRole('link', { name: /^Sign in/ }).click();
            await expect(page).toHaveURL('/account/sync');
            await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
            await expect(page.getByRole('button', { name: 'Continue with Apple' })).toBeVisible();

            // No tick to agree to first: keeping notes is asked once signed in (SYN-10)
            await expect(page.getByRole('checkbox')).toHaveCount(0);

            await form.email.fill('');
            await form.send.click();
            await expect(page.getByText('Enter your email address.')).toBeVisible();
            await expect(form.email).toBeFocused();
            await form.email.fill('nope');
            await form.send.click();
            await expect(
                page.getByText("That isn't an email address. Check it and try again.")
            ).toBeVisible();
            expect(supabase.callsTo('auth/v1/otp')).toEqual([]);

            supabase.otp = 429;
            await form.email.fill('me@example.com');
            await form.send.click();
            await expect(
                page.getByText('Too many sign-in emails for now. Wait a while, then try again.')
            ).toBeVisible();

            supabase.otp = 'abort';
            await form.send.click();
            // In red under the email, and read out
            await expect(page.getByRole('alert')).toHaveText(
                "The email couldn't be sent. Check your connection and try again."
            );
        }
    );

    test('REG-ACC-02 signing in with the code', { tag: '@p1' }, async ({ app, page }) => {
        const supabase = new FakeSupabase(page);
        await supabase.install();
        const form = signIn(page);
        await app.goto('/account/sync');

        await form.email.fill(' me@example.com ');
        await form.send.click();
        await expect(page.getByText(/We've sent a 6-digit code to/)).toContainText(
            "We've sent a 6-digit code to me@example.com. Type it here to sign in."
        );
        expect(supabase.callsTo('auth/v1/otp')[0].body).toMatchObject({
            email: 'me@example.com',
        });
        await expect(page.getByRole('button', { name: 'Use another email' })).toBeVisible();

        // Send another code waits the minute Supabase makes an address wait, counting down
        const resend = page.getByRole('button', { name: /^Send another code/ });
        await expect(resend).toBeDisabled();
        await expect(resend).toHaveText('Send another code in 60s');
        await page.clock.runFor(60_000);
        await expect(resend).toHaveText('Send another code');
        await resend.click();
        await expect(page.getByText("We've sent another code to me@example.com.")).toBeVisible();
        expect(supabase.callsTo('auth/v1/otp')).toHaveLength(2);
        await expect(form.code).toBeFocused();
        await expect(resend).toBeDisabled();

        await form.code.fill('12a');
        await form.submit.click();
        await expect(
            page.getByText('The code is the 6 digits in the email, e.g. 123456.')
        ).toBeVisible();

        supabase.verify = 403;
        // From the first box, each digit replacing what's there and moving on to the next
        await form.code.click({ position: { x: 10, y: 20 } });
        await page.keyboard.type('123456');
        await expect(form.code).toHaveValue('123456');
        await expect(form.code).toBeFocused();
        // Sent as soon as the last digit's in, with nothing to press
        // Under the code, which is marked wrong until it's changed
        await expect(page.getByRole('alert')).toHaveText(
            "That code didn't work: it may be wrong, or expired. Check it, or send another code."
        );
        await expect(form.code).toHaveAttribute('aria-invalid', 'true');
        expect(supabase.callsTo('auth/v1/verify')).toHaveLength(1);

        supabase.verify = 200;
        await form.code.fill('123 456');
        await expect(page).toHaveURL('/home');
        await expect(app.undoBar).toContainText('Signed in as me@example.com');
        // The space typed in the code is left out
        expect(supabase.callsTo('auth/v1/verify').at(-1)?.body).toMatchObject({ token: '123456' });
        // Fetched, then this device's Legs sent
        await expect.poll(() => supabase.callsTo('rpc/push_records').length).toBeGreaterThan(0);
        expect(supabase.callsTo('rpc/pull_records').length).toBeGreaterThan(0);
        expect(JSON.stringify(supabase.callsTo('rpc/push_records')[0].body)).toContain('"Legs"');

        await app.tab('You').click();
        // On the page itself, as the bar at the bottom says it too
        await expect(page.getByText('Signed in as me@example.com', { exact: true })).toBeVisible();
        await expect(page.getByText(/Synced at /)).toBeVisible();
        // Signing out and deleting have a page of their own
        const leaving = page.getByRole('link', { name: 'Sign out or delete' });
        await leaving.click();
        await expect(page).toHaveURL('/account/leaving');
        await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Delete account' })).toBeVisible();
        // Back on You, on the row it left from
        await app.backLink('You').click();
        await expect(leaving).toBeFocused();
        await page.getByRole('link', { name: 'Sync and privacy' }).click();
        // An account that keeps notes already isn't asked again
        await expect(
            page.getByRole('switch', { name: 'Keep notes with my account' })
        ).toBeChecked();
        await expect(page.getByRole('dialog')).toHaveCount(0);
    });
});

test.describe('Google and Apple, and links that come back with an error', () => {
    for (const name of ['Google', 'Apple']) {
        test(
            `REG-ACC-03 Continue with ${name} goes to ${name}`,
            { tag: '@p2' },
            async ({ app, page }) => {
                const supabase = new FakeSupabase(page);
                await supabase.install();
                await app.goto('/account/sync');
                await page.getByRole('button', { name: `Continue with ${name}` }).click();
                await expect.poll(() => supabase.callsTo('auth/v1/authorize').length).toBe(1);
            }
        );
    }

    for (const [link, said] of [
        [
            '/account#error=access_denied&error_description=cancelled',
            "Signing in didn't finish. Try again, or sign in another way.",
        ],
        [
            // Landing on the wrong page, it goes on to You
            '/home#error=access_denied&error_code=otp_expired',
            "Signing in didn't finish. Try again, or sign in another way.",
        ],
    ]) {
        test(
            `REG-ACC-03 a link back with an error: ${link}`,
            { tag: '@p2' },
            async ({ app, page }) => {
                await app.goto(link);
                await expect(page).toHaveURL('/account');
                await expect(page.getByRole('alert').filter({ hasText: said })).toBeVisible();
            }
        );
    }

    test('REG-ACC-03 a real Google or Apple sign-in', { tag: '@p2' }, () => {
        test.skip(
            true,
            "Manual: sign in with Google and with Apple on a Vercel preview, in Safari on an iPhone, and in the iPhone app, as they're Google's and Apple's pages and the real Content-Security-Policy."
        );
    });
});

test.describe('signing in from the welcome screen', () => {
    test.use({ onboarding: 'show' });

    for (const withProfile of [false, true]) {
        test(
            `REG-ACC-04 signing in from the welcome screen, ${withProfile ? 'with' : 'without'} a profile`,
            {
                tag: '@p1',
            },
            async ({ app, page }) => {
                const supabase = new FakeSupabase(page);
                const now = Date.parse(NOW);
                if (withProfile) {
                    supabase.pull = [
                        {
                            seq: 1,
                            kind: 'profile',
                            id: 'me',
                            updated_at: now,
                            deleted_at: null,
                            version: 15,
                            data: {
                                id: 'me',
                                updatedAt: now,
                                name: 'Sam',
                                bodyFigure: 'male',
                                trainingGoal: 'fitness',
                                weightUnit: 'lb',
                                myEquipment: [],
                            },
                        },
                    ];
                }
                await supabase.install();
                const form = signIn(page);
                await app.goto('/home');
                await form.email.fill('me@example.com');
                await form.send.click();
                await form.code.fill('123456');

                if (withProfile) {
                    // Its profile comes with it, so nothing's asked
                    await expect(page).toHaveURL('/home');
                    await expect(app.heading('Good morning, Sam')).toBeVisible();
                    await app.tab('You').click();
                    await expect(
                        page.getByRole('link', { name: /^Profile Fitness, / })
                    ).toBeVisible();
                    await expect(page.getByRole('link', { name: /^Weights lb/ })).toBeVisible();
                } else {
                    await expect(page).toHaveURL('/welcome/setup');
                    await expect(page.getByText('Question 1 of 7')).toBeVisible();
                    // "Signed in as…" shows under the setup's buttons, not over them
                    await expect(app.undoBar).toContainText('Signed in as me@example.com');
                    const bar = await app.undoBar.boundingBox();
                    const skip = await page
                        .getByRole('button', { name: 'Skip for now' })
                        .boundingBox();
                    expect(skip!.y + skip!.height).toBeLessThanOrEqual(bar!.y);
                    await page.getByRole('button', { name: 'Next' }).click();
                    await expect(page.getByText('Question 2 of 7')).toBeVisible();
                }
            }
        );
    }
});

test.describe('signed in', () => {
    test.use({
        storage: {
            ...signedIn('me@example.com', Date.parse(NOW)),
            ...seed.workouts([legs]),
            ...seed.history([run(legs, '2026-11-10T18:00')]),
            ...seed.settings({ theme: 'light', name: 'Sam' }),
        },
    });

    test('REG-ACC-05 signing out', { tag: '@p1' }, async ({ app, page }) => {
        const supabase = new FakeSupabase(page);
        await supabase.install();
        await app.goto('/account/leaving');
        await page.getByRole('button', { name: 'Sign out' }).click();
        await expect(app.undoBar).toContainText(
            'Signed out. Your data was removed from this device; your account keeps it.'
        );
        await expect(page).toHaveURL('/account');
        expect(await app.storageItem('workouts')).toBeNull();
        expect(await app.storageItem(AUTH_KEY)).toBeNull();
        expect(await app.storageItem('sync')).toBeNull();
        // The theme's this device's, so it stays; the name was the account's profile
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        // So do the tours seen: signing in again doesn't show them again
        expect(await app.storageItem('tour')).toBe('seen');
        expect(await app.storageItem('tour-plan')).toBe('seen');
        await app.goto('/account/profile');
        await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('');
        await app.goto('/history?tab=log');
        await expect(new HistoryPage(page).entries).toHaveCount(0);
        await app.goto('/home');
        await expect(page).toHaveURL('/welcome');
    });

    test(
        'REG-ACC-05 signing out with changes not synced',
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.push = 'abort';
            await supabase.install();
            await app.goto('/account/leaving');
            const signOut = page.getByRole('button', { name: 'Sign out' });
            await signOut.click();
            await expect(
                page.getByRole('group', {
                    name: /^Some changes on this device haven't synced, maybe because you're offline/,
                })
            ).toBeVisible();
            await page.getByRole('button', { name: 'Cancel' }).click();
            await expect(signOut).toBeFocused();
            expect(await app.storageItem(AUTH_KEY)).not.toBeNull();

            await signOut.click();
            await page.getByRole('button', { name: 'Sign out anyway' }).click();
            await expect(app.undoBar).toContainText('Signed out.');
            expect(await app.storageItem('workouts')).toBeNull();
        }
    );

    test(
        "REG-ACC-05 signing out when Supabase's server doesn't answer",
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.logout = 'hang';
            await supabase.install();
            await app.goto('/account/leaving');
            await page.getByRole('button', { name: 'Sign out' }).click();
            await expect(page.getByText('Signing out…')).toBeVisible();
            await expect.poll(() => supabase.callsTo('auth/v1/logout').length).toBe(1);

            // It waits 5 seconds for the server, then clears the device without it
            await page.clock.runFor(5_000);
            await expect(app.undoBar).toContainText('Signed out.');
            expect(await app.storageItem(AUTH_KEY)).toBeNull();
            expect(await app.storageItem('workouts')).toBeNull();
        }
    );

    test(
        "REG-ACC-05 signing out when the sync before it doesn't finish",
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.pull = 'hang';
            await supabase.install();
            await app.goto('/account/leaving');
            await page.getByRole('button', { name: 'Sign out' }).click();
            await expect(page.getByText('Syncing before signing out…')).toBeVisible();

            // It waits 10 seconds for the sync, then asks, as when offline
            await page.clock.runFor(10_000);
            await expect(
                page.getByRole('group', {
                    name: /^Some changes on this device haven't synced, maybe because you're offline/,
                })
            ).toBeVisible();
            await page.getByRole('button', { name: 'Sign out anyway' }).click();
            await expect(app.undoBar).toContainText('Signed out.');
            expect(await app.storageItem(AUTH_KEY)).toBeNull();
        }
    );

    test('REG-ACC-06 deleting the account', { tag: '@p2' }, async ({ app, page }) => {
        const supabase = new FakeSupabase(page);
        await supabase.install();
        await app.goto('/account/leaving');
        const remove = page.getByRole('button', { name: 'Delete account' });
        await remove.click();
        await expect(
            page.getByRole('group', {
                name: /^This deletes your account and everything of yours/,
            })
        ).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(remove).toBeFocused();
        expect(supabase.callsTo('rpc/delete_my_account')).toEqual([]);

        supabase.deleteAccount = 500;
        await remove.click();
        await page.getByRole('button', { name: 'Delete my account' }).click();
        await expect(page.getByRole('alert')).toHaveText(
            "Your account couldn't be deleted. Check your connection and try again."
        );
        // The warning closes, to be tried again from Delete account
        await expect(remove).toBeFocused();
        expect(await app.storageItem(AUTH_KEY)).not.toBeNull();

        supabase.deleteAccount = 204;
        await remove.click();
        await page.getByRole('button', { name: 'Delete my account' }).click();
        await expect(app.undoBar).toContainText(
            'Your account has been deleted, and its data removed from this device.'
        );
        expect(supabase.callsTo('rpc/delete_my_account').length).toBeGreaterThan(1);
        expect(await app.storageItem('workouts')).toBeNull();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    });

    test(
        'REG-ACC-06 sync status: offline, then back',
        { tag: '@p2' },
        async ({ app, page, context }) => {
            const supabase = new FakeSupabase(page);
            await supabase.install();
            // Workouts' code loaded first, as nothing can load offline
            await app.goto('/library');
            await app.tab('You').click();
            await expect(page.getByText(/Synced at /)).toBeVisible();

            await context.setOffline(true);
            supabase.push = 'abort';
            await app.tab('Workouts').click();
            await page.getByRole('button', { name: 'Favourite Legs' }).click();
            await app.tab('You').click();
            await expect(
                page.getByText("You're offline: it'll sync when you're back online.")
            ).toBeVisible();

            supabase.push = 200;
            const before = supabase.callsTo('rpc/push_records').length;
            await context.setOffline(false);
            await expect
                .poll(() =>
                    supabase
                        .callsTo('rpc/push_records')
                        .slice(before)
                        .map((call) => JSON.stringify(call.body))
                        .join()
                )
                .toContain('"kind":"ready-made-favourite"');
        }
    );

    test.describe('when the server fails', () => {
        test('REG-ACC-06 a sync that fails says so', { tag: '@p2' }, async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.pull = 500;
            await supabase.install();
            await app.goto('/account');
            await expect(
                page.getByText("It couldn't sync just now, and will try again in a minute.")
            ).toBeVisible();
        });
    });
});

test.describe('a session the server has ended', () => {
    test.use({
        storage: {
            // Expired an hour ago, so it's refreshed as the app opens, which the server turns down
            ...signedIn('me@example.com', Date.parse(NOW) - 2 * 3600_000),
            ...seed.workouts([legs]),
            ...seed.settings({ theme: 'light' }),
        },
    });

    test('REG-ACC-05 signed out by the server', { tag: '@p1' }, async ({ app, page }) => {
        const supabase = new FakeSupabase(page);
        supabase.user = 401;
        await supabase.install();
        await app.goto('/account');
        await expect(app.undoBar).toContainText(
            'You were signed out, so your data was removed from this device. Signing in again brings back what your account has.'
        );
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        expect(await app.storageItem('workouts')).toBeNull();
    });
});

test.describe('keeping notes with the account, signed in', () => {
    test.use({ storage: signedIn('me@example.com', Date.parse(NOW)) });

    test(
        'REG-ACC-07 an account that keeps no notes is asked once, after signing in',
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.consent = null;
            await supabase.install();
            await app.goto('/home');
            const ask = page.getByRole('dialog', { name: 'Keep your notes too?' });
            await expect(ask).toBeVisible();
            const tick = ask.getByRole('checkbox', { name: /I agree that notes I write/ });
            await expect(tick).not.toBeChecked();
            const go = ask.getByRole('button', { name: 'Continue' });
            await expect(go).toBeFocused();

            supabase.consentAnswer = 'abort';
            await tick.check();
            await go.click();
            await expect(
                ask.getByText("That couldn't be saved. Check your connection and try again.")
            ).toBeVisible();

            supabase.consentAnswer = 200;
            await go.click();
            await expect(ask).toHaveCount(0);
            expect(supabase.callsTo('rpc/give_health_consent').at(-1)!.body).toEqual({
                notice_date: PRIVACY_NOTICE_DATE,
            });

            await app.tab('You').click();
            await page.getByRole('link', { name: 'Sync and privacy' }).click();
            await expect(
                page.getByRole('switch', { name: 'Keep notes with my account' })
            ).toBeChecked();
            await expect(page.getByText(/Agreed on 11 November 2026\./)).toBeVisible();
        }
    );

    test(
        "REG-ACC-07 unticked, notes stay on this device, and it isn't asked again",
        { tag: '@p2' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.consent = null;
            await supabase.install();
            await app.goto('/home');
            const ask = page.getByRole('dialog', { name: 'Keep your notes too?' });
            await ask.getByRole('button', { name: 'Continue' }).click();
            await expect(ask).toHaveCount(0);
            expect(supabase.callsTo('rpc/give_health_consent')).toEqual([]);

            await app.reload();
            await expect(app.tab('You')).toBeVisible();
            await expect(ask).toHaveCount(0);
            await app.tab('You').click();
            await page.getByRole('link', { name: 'Sync and privacy' }).click();
            await expect(
                page.getByRole('switch', { name: 'Keep notes with my account' })
            ).not.toBeChecked();
        }
    );

    test(
        "REG-ACC-07 switched off and on under Sync and privacy; none when it can't be looked up",
        { tag: '@p2' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            await supabase.install();
            await app.goto('/account/sync');
            const keep = page.getByRole('switch', { name: 'Keep notes with my account' });
            await expect(keep).toBeChecked();
            await expect(
                page.getByText(
                    'Agreed on 8 November 2026. Notes may mention your health. Turn off to delete them from your account; they stay on this device.'
                )
            ).toBeVisible();

            supabase.consentAnswer = 'abort';
            await keep.click();
            await expect(
                page.getByText("That couldn't be saved. Check your connection and try again.")
            ).toBeVisible();
            await expect(keep).toBeChecked();

            supabase.consentAnswer = 200;
            await keep.click();
            await expect(keep).not.toBeChecked();
            // The one offline, then this one
            expect(supabase.callsTo('rpc/withdraw_health_consent')).toHaveLength(2);
            await expect(
                page.getByText(/Notes may mention your health, so they stay on this device\./)
            ).toBeVisible();

            await keep.click();
            await expect(keep).toBeChecked();

            supabase.consentAnswer = 'abort';
            await app.reload();
            await expect(page.getByText('Signed in as me@example.com.')).toBeVisible();
            await expect(keep).toHaveCount(0);
        }
    );
});

test.describe('a code for a free membership', () => {
    test.use({ storage: signedIn('me@example.com', Date.parse(NOW)) });

    test(
        'REG-ACC-08 a code from the link it came with (MEM-1, MEM-2)',
        { tag: '@p2' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            supabase.codes['K7QM-2XVD-9RTA'] = { until: Date.parse('2027-11-11T09:00:00Z') };
            await supabase.install();
            const code = page.getByRole('textbox', { name: 'Code' });
            const use = page.getByRole('button', { name: 'Use code' });
            const row = page.getByRole('link', { name: 'Membership' });

            await app.goto('/account');
            await expect(page.getByText('Signed in as me@example.com')).toBeVisible();
            await expect(row).toHaveCount(0);

            await app.goto('/redeem');
            await expect(page).toHaveURL('/account/membership');
            await code.fill('AAAA-BBBB-CCCC');
            await use.click();
            await expect(page.getByRole('alert')).toHaveText(
                "That code isn't right. Check it against the one you were sent."
            );
            await expect(code).toBeFocused();

            await code.fill('K7QM-2XVD-9RTA');
            await use.click();
            await expect(
                page.getByText('Your membership is free until 11 November 2027.')
            ).toBeFocused();

            await app.goto('/account');
            await row.click();
            await expect(page).toHaveURL('/account/membership');
        }
    );
});

test.describe('a membership with no signal', () => {
    test.use({ storage: signedIn('me@example.com', Date.parse(NOW)) });

    test(
        "REG-ACC-10 it's remembered offline, past the sign-in's hour (MEM-2)",
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            const until = Date.parse('2027-11-11T09:00:00Z');
            supabase.membership = { until };
            await supabase.install();
            await app.goto('/account/membership');
            await expect(
                page.getByText('Your membership is free until 11 November 2027.')
            ).toBeVisible();

            supabase.offline = true;
            await app.goto('/account/membership');
            await expect(
                page.getByText('Your membership is free until 11 November 2027.')
            ).toBeVisible();

            // The sign-in lasts an hour, then has to be renewed, which Supabase tries for a while
            await page.clock.fastForward('02:00:00');
            await app.goto('/account/membership');
            const remembered = page.getByText(
                'You have a membership, last known to run until 11 November 2027.'
            );
            // Moved on until it gives up, as on a busy machine it may not have started trying yet
            await expect(async () => {
                await page.clock.fastForward('01:00');
                await expect(remembered).toBeVisible({ timeout: 1000 });
            }).toPass({ timeout: 20_000 });
            expect(await axeViolations(page)).toEqual([]);

            supabase.offline = false;
            await app.goto('/account/membership');
            await expect(
                page.getByText('Your membership is free until 11 November 2027.')
            ).toBeVisible();
        }
    );
});

test.describe('starting a workout once it needs a membership', () => {
    const locked = { ...seed.workouts([legs]), 'members-only': 'on' };
    const needed = (page: import('@playwright/test').Page) =>
        page.getByRole('dialog', { name: 'You need a membership to start' });

    test.describe('as a guest', () => {
        test.use({ storage: locked });

        test(
            'REG-ACC-11 a guest is told they need one, and loses nothing (MEM-7)',
            { tag: '@p1' },
            async ({ app, page }) => {
                await app.goto('/library');
                const start = page.getByRole('button', { name: 'Start Legs', exact: true });
                await start.click();
                await expect(needed(page)).toBeVisible();
                await expect(needed(page).getByRole('heading')).toBeFocused();
                expect(await axeViolations(page)).toEqual([]);
                await page.keyboard.press('Escape');
                await expect(needed(page)).toHaveCount(0);
                await expect(start).toBeFocused();
                await expect(page).toHaveURL('/library');

                // Create keeps what's been made, to save instead
                await app.goto('/setup');
                const create = new CreatePage(page);
                await create.build('Push', [{ kind: 'Reps', name: 'Push-ups', reps: 10 }]);
                await create.start.click();
                await expect(needed(page)).toBeVisible();
                await page.keyboard.press('Escape');
                await expect(create.title).toHaveValue('Push');
                await create.save.click();
                await expect(page).toHaveURL(/\/library/);

                await page.getByRole('button', { name: 'Start Push', exact: true }).click();
                await needed(page).getByRole('link', { name: 'See membership' }).click();
                await expect(page).toHaveURL('/account/membership');
                await expect(needed(page)).toHaveCount(0);
            }
        );
    });

    test.describe('signed in', () => {
        test.use({ storage: { ...locked, ...signedIn('me@example.com', Date.parse(NOW)) } });

        test(
            "REG-ACC-12 a member's workout starts, with no signal too (MEM-7)",
            { tag: '@p1' },
            async ({ app, page }) => {
                const supabase = new FakeSupabase(page);
                supabase.pull = 'hang';
                await supabase.install();
                await app.goto('/library');
                await page.getByRole('button', { name: 'Start Legs', exact: true }).click();
                await expect(needed(page)).toBeVisible();
                await page.keyboard.press('Escape');

                // Joined since, in another tab, say
                supabase.membership = { until: Date.parse('2027-11-11T09:00:00Z') };
                const run = new WorkoutPage(page);
                await run.startFromLibrary('Legs');
                await run.endWorkout();

                supabase.offline = true;
                await app.goto('/library');
                await run.startFromLibrary('Legs');
            }
        );
    });
});

test.describe('paying for a membership', () => {
    test.use({ storage: signedIn('me@example.com', Date.parse(NOW)) });

    test(
        'REG-ACC-09 joining, coming back from paying, and cancelling (MEM-3, MEM-4)',
        { tag: '@p1' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            const until = Date.parse('2026-11-18T09:00:00Z');
            const paid = { until, renews: true, status: 'trialing' };
            supabase.billing = {
                offer: () => ({
                    status: 'open',
                    trialDays: 7,
                    plans: [
                        { plan: 'monthly', amount: 299, currency: 'gbp' },
                        { plan: 'yearly', amount: 2499, currency: 'gbp' },
                    ],
                }),
                join: () => ({ status: 'ok', url: 'https://checkout.stripe.com/c/pay/test' }),
                refresh: () => {
                    supabase.membership = { until, paid };
                    return { status: 'ok' };
                },
                cancel: () => {
                    supabase.membership = { until, paid: { ...paid, renews: false } };
                    return { status: 'ok' };
                },
            };
            await supabase.install();
            await page.route('https://checkout.stripe.com/**', (route) =>
                route.fulfill({ contentType: 'text/html', body: '<h1>Stripe</h1>' })
            );

            await app.goto('/account/membership');
            await page.getByRole('tab', { name: 'Yearly' }).click();
            await expect(page.getByText('Then £24.99 on 18 November 2026')).toBeVisible();
            expect(await axeViolations(page)).toEqual([]);
            await page.getByRole('button', { name: 'Start free, then pay £24.99 a year' }).click();
            await expect(page.getByRole('heading', { name: 'Stripe' })).toBeVisible();
            expect(supabase.callsTo('functions/v1/billing').at(-1)?.body).toEqual({
                action: 'join',
                plan: 'yearly',
            });

            // As Stripe's page comes back
            await app.goto('/account/membership?joined');
            await expect(page.getByText('Your free trial ends on 18 November 2026')).toBeFocused();
            await expect(page).toHaveURL('/account/membership');

            await page.getByRole('button', { name: 'Cancel membership' }).click();
            await page
                .getByRole('group', { name: 'Cancel your membership?' })
                .getByRole('button', { name: 'Cancel membership' })
                .click();
            await expect(page.getByText('Your membership is cancelled.')).toBeFocused();
        }
    );
});

test(
    'REG-ACC-08 signing in with Google for a code comes back to it (MEM-1)',
    { tag: '@p2' },
    async ({ app, page }) => {
        const supabase = new FakeSupabase(page);
        await supabase.install();
        await app.goto('/redeem');
        // Read before going to Google, as the page is on its way out after
        const now = await page.evaluate(() => Date.now());
        await page.getByRole('button', { name: 'Continue with Google' }).click();
        await expect.poll(() => supabase.callsTo('auth/v1/authorize').length).toBe(1);
        // Google's page is blocked here, so it's the browser's error page it lands on
        await expect(page).toHaveURL(/^chrome-error:/);

        // As Google comes back: You, with a sign-in in the address
        const { refresh_token, expires_in, expires_at } = session('me@example.com', now);
        await app.goto(
            `/account#access_token=${jwt(expires_at)}&refresh_token=${refresh_token}` +
                `&expires_in=${expires_in}&expires_at=${expires_at}&token_type=bearer`
        );
        await expect(page).toHaveURL('/account/membership');
        await expect(page.getByRole('textbox', { name: 'Code' })).toBeVisible();
    }
);

/** An access token of the right shape, as Supabase's client reads the one in the address. */
function jwt(exp: number): string {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: 'me', exp })}.c2lnbmF0dXJl`;
}
