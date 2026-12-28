import { axeViolations } from './axe';
import { expect, test } from './fixtures';
import { AUTH_KEY } from './supabase';

// The sales page at / (docs/features/sales-page.md), for people new to the app

test.describe('someone new', () => {
    test.use({ onboarding: 'show' });

    test('REG-SAL-01 sees the sales page, and Start free opens the app (SAL-1)', async ({
        page,
        network,
    }) => {
        await page.goto('/');
        await expect(page).toHaveURL('/');
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: 'The workout timer that remembers what you lifted.',
            })
        ).toBeVisible();
        expect(network.blocked).toEqual([]);

        await page.getByRole('link', { name: 'Start free' }).first().click();
        await expect(page).toHaveURL('/welcome');

        // Back to it, as they haven't started yet
        await page.goBack();
        await expect(page.getByRole('link', { name: 'Start free' }).first()).toBeVisible();
    });

    test('REG-SAL-02 a set to try: Done, a rest, a plank and a new best (SAL-2)', async ({
        page,
    }) => {
        await page.goto('/');
        const demo = page.getByRole('group', { name: 'Try a set' });
        await expect(demo).toContainText('Last time: 15 @ 16 kg');

        await demo.getByRole('button', { name: 'Done' }).click();
        await expect(demo).toContainText('Then Plank');
        const skip = demo.getByRole('button', { name: 'Skip rest' });
        await expect(skip).toBeFocused();

        // The rest runs out by itself, on to the plank
        await page.clock.runFor(5200);
        await expect(demo).toContainText('Then finish');
        await demo.getByRole('button', { name: 'Skip' }).click();
        await expect(demo).toContainText('New best');
        await expect(demo).toContainText('Up from 16 kg');
        await demo.getByRole('button', { name: 'Try it again' }).click();
        await expect(demo).toContainText('Last time: 15 @ 16 kg');
    });

    test('REG-SAL-03 passes axe and fits the screen (SAL-1)', async ({ page }) => {
        await page.goto('/');
        expect(await axeViolations(page)).toEqual([]);
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        ).toBeLessThanOrEqual(0);
    });

    test('REG-SAL-04 a sign-in that comes back to / goes to You (SAL-3)', async ({ page }) => {
        await page.goto('/#error=access_denied&error_code=otp_expired');
        await expect(page).toHaveURL('/account');
    });
});

test.describe('someone using the app', () => {
    test('REG-SAL-04 goes straight to Today, but can ask for the page (SAL-3)', async ({
        page,
    }) => {
        await page.goto('/?ref=reddit');
        await expect(page).toHaveURL('/home?ref=reddit');
        await page.goto('/?about');
        await expect(page.getByRole('link', { name: 'Start free' }).first()).toBeVisible();
    });
});

test.describe('someone signed in, on a device not welcomed', () => {
    test.use({ onboarding: 'show', storage: { [AUTH_KEY]: '{}' } });

    test('REG-SAL-04 goes to the app (SAL-3)', async ({ page }) => {
        await page.goto('/', { waitUntil: 'commit' });
        await expect(page).not.toHaveURL('/');
    });
});
