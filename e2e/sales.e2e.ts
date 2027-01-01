import { axeViolations } from './axe';
import { expect, test } from './fixtures';
import { AUTH_KEY } from './supabase';
import { frames } from './workout-page';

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
        await expect(demo).toContainText('Last time: 14 @ 16 kg');

        await demo.getByRole('button', { name: 'Done' }).click();
        await expect(demo).toContainText('Then Plank');
        const skip = demo.getByRole('button', { name: 'Skip rest' });
        await expect(skip).toBeFocused();

        // The rest runs out by itself, on to the plank
        await page.clock.runFor(5200);
        await expect(demo).toContainText('Then finish');
        await demo.getByRole('button', { name: 'Skip' }).click();
        await expect(demo).toContainText('New best');
        await expect(demo).toContainText('Up from 14');
        await demo.getByRole('button', { name: 'Try it again' }).click();
        await expect(demo).toContainText('Last time: 14 @ 16 kg');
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

test.describe('someone new, with motion', () => {
    test.use({ onboarding: 'show', reducedMotion: 'no-preference' });

    test('REG-SAL-05 its parts come in as they are scrolled to, and stay (SAL-1)', async ({
        page,
    }) => {
        await page.goto('/');
        const heading = page.getByRole('heading', { name: 'Why I made it' });
        await expect(heading).toHaveCSS('opacity', '0');

        // All the way down, a screen at a time, as someone reading does
        const { height } = page.viewportSize()!;
        const screens = await page.evaluate(
            (h) => Math.ceil(document.documentElement.scrollHeight / h),
            height
        );
        for (let i = 1; i <= screens; i++) {
            await page.evaluate(
                (top) => scrollTo({ top, behavior: 'instant' }),
                (i * height * 4) / 5
            );
            await frames(page, 3);
        }
        await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
        await expect(heading).toHaveCSS('opacity', '1');
        await expect(page.locator('.enter:not(.entered), .enter-each:not(.entered)')).toHaveCount(
            0
        );
        // Settled: nothing left see-through, or moved from its place
        await expect
            .poll(() =>
                page.evaluate(
                    () =>
                        [...document.querySelectorAll('main *')].filter((el) =>
                            el
                                .getAnimations()
                                .some(
                                    (each) =>
                                        each instanceof CSSTransition &&
                                        each.playState !== 'finished'
                                )
                        ).length
                )
            )
            .toBe(0);
        expect(await axeViolations(page)).toEqual([]);
    });
});

test.describe('the screens, with motion', () => {
    test.use({ onboarding: 'show', reducedMotion: 'no-preference' });

    test('REG-SAL-07 tilt towards the mouse, or with the scroll on a phone (SAL-1)', async ({
        page,
        isMobile,
    }) => {
        await page.goto('/');
        const screen = page.locator('.screen--best');
        const tilt = () =>
            screen.locator('.tilt').evaluate((el: HTMLElement) => el.style.transform);
        const middleAt = (share: number) =>
            screen.evaluate((el, at) => {
                const { top, height } = el.getBoundingClientRect();
                const middle = top + scrollY + height / 2;
                scrollTo({ top: middle - innerHeight * at, behavior: 'instant' });
            }, share);
        await middleAt(0.5);
        await expect(screen).toHaveCSS('transform', 'none');
        if (isMobile) {
            await middleAt(0.8);
            await expect.poll(tilt).toMatch(/rotateX\([1-9]/);
            await middleAt(0.2);
            await expect.poll(tilt).toMatch(/rotateX\(-[1-9]/);
            return;
        }
        const { x, y, width, height } = (await screen.boundingBox())!;
        await page.mouse.move(x + width * 0.9, y + height * 0.1);
        await expect.poll(tilt).toMatch(/rotateX\([1-9].*rotateY\([1-9]/);
        await page.mouse.move(x + width * 0.1, y + height * 0.9);
        await expect.poll(tilt).toMatch(/rotateX\(-[1-9].*rotateY\(-[1-9]/);
        await page.mouse.move(5, 5);
        await expect.poll(tilt).toBe('');
    });
});

test.describe('the swing', () => {
    test.use({ onboarding: 'show' });

    test('REG-SAL-06 waits for Play with reduced motion, and can be paused (SAL-1)', async ({
        page,
    }) => {
        await page.goto('/');
        // Nothing waits to be scrolled to, either
        await expect(page.getByRole('heading', { name: 'Why I made it' })).toHaveCSS(
            'opacity',
            '1'
        );
        await page.locator('#swing').scrollIntoViewIfNeeded();
        const paused = () =>
            page.locator('#swing video').evaluate((el: HTMLVideoElement) => el.paused);
        expect(await paused()).toBe(true);
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        // And the screens stay flat
        await expect(page.locator('#swing')).toHaveCSS('transform', 'none');
        const pause = page.getByRole('button', { name: 'Pause', exact: true });
        await expect(pause).toBeFocused();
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
