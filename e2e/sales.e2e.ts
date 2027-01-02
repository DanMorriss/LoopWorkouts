import type { Locator, Page } from '@playwright/test';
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

/** How much a part of the page shows, through everything it's in. */
function shownAt(part: Locator): Promise<number> {
    return part.evaluate((el) => {
        let shown = 1;
        for (let each: Element | null = el; each; each = each.parentElement) {
            shown *= Number(getComputedStyle(each).opacity);
        }
        return shown;
    });
}

/** A screen too short for the scenes, which has the page as browsers without them do. */
async function withoutScenes(page: Page): Promise<void> {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 540 });
}

test.describe('the scenes', () => {
    test.use({ onboarding: 'show', reducedMotion: 'no-preference' });

    test('REG-SAL-08 are moved by the scroll, both ways, and end readable (SAL-1)', async ({
        page,
    }) => {
        await page.goto('/');
        /** Scrolls so much of the way through a scene held still. */
        const through = async (scene: string, share: number) => {
            await page.locator(scene).evaluate((el, at) => {
                const { top, height } = el.getBoundingClientRect();
                scrollTo({
                    top: top + scrollY + (height - innerHeight) * at,
                    behavior: 'instant',
                });
            }, share);
            await frames(page, 3);
        };
        // The reps go up, and back down as it's scrolled back
        const shown = () =>
            page
                .locator('.wheel li')
                .evaluateAll((rows) =>
                    rows
                        .filter((row) => Number(getComputedStyle(row).opacity) > 0.9)
                        .map((row) => row.querySelector('b')!.textContent)
                );
        for (const [share, reps] of [
            [0.2, '14'],
            [0.48, '15'],
            [0.8, '16'],
            [0.2, '14'],
        ] as const) {
            await through('.beat', share);
            await expect.poll(shown).toEqual([reps]);
            await expect(page.locator('#beat-title')).toBeInViewport({ ratio: 0.9 });
        }

        // Each scene's gone by the time the next takes its place, and is all there when it has
        const scenes = ['.swap', '.beat', '.cool', '.week'];
        for (const scene of scenes) {
            await through(scene, 0.9);
            for (const each of scenes) {
                const words = page.locator(`${each} h2`);
                await expect.poll(() => shownAt(words)).toBe(each === scene ? 1 : 0);
                if (each === scene) {
                    await expect(words).toBeInViewport({ ratio: 0.9 });
                }
            }
            expect(await axeViolations(page)).toEqual([]);
        }
        // The body's front and back, then the bars in their place
        const [front, back, bars] = [
            page.locator('.body__side').first(),
            page.locator('.body__side').last(),
            page.locator('.bars'),
        ];
        const partsShown = () => Promise.all([front, back, bars].map(shownAt));
        // The heading turns with them, from what's worked to what's missed
        const turns = ['.week__worked', '.week__missed'].map((each) => page.locator(each));
        const turnsShown = () => Promise.all(turns.map(shownAt));
        await through('.week', 0.38);
        await expect.poll(partsShown).toEqual([1, 1, 0]);
        await expect.poll(turnsShown).toEqual([1, 0]);
        await expect(front).toBeInViewport({ ratio: 0.9 });
        await expect(back).toBeInViewport({ ratio: 0.9 });
        await through('.week', 1);
        await expect.poll(partsShown).toEqual([0, 0, 1]);
        await expect.poll(turnsShown).toEqual([0, 1]);
        await expect(page.locator('.bars li').last()).toBeInViewport({ ratio: 0.9 });
        await expect(page.locator('.bars li').first()).toHaveText('Abs12 of 6 sets');
        await expect(page.locator('.week__card')).toBeInViewport({ ratio: 0.9 });
        await expect(page.locator('.week__card')).toContainText('Kettlebell push and pull');

        // The rest is there to be read once it's in the middle of the screen
        for (const words of await page
            .locator('.ready h2, .ready__ways > li, .maker h2, .questions dl > div, .close h2')
            .all()) {
            await words.evaluate((el) =>
                el.scrollIntoView({ block: 'center', behavior: 'instant' })
            );
            await expect(words).toBeInViewport({ ratio: 0.9 });
        }
        await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
        await frames(page, 3);
        expect(await axeViolations(page)).toEqual([]);
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        ).toBeLessThanOrEqual(0);
    });
});

test.describe('the workout run by the scroll', () => {
    test.use({ onboarding: 'show', reducedMotion: 'no-preference' });

    test('REG-SAL-09 shows each step with its 3D figure, and Done goes on (SAL-4)', async ({
        page,
    }) => {
        await page.goto('/');
        const session = page.getByRole('group', { name: 'Try the workout' });
        await page.locator('#session').evaluate((el) => {
            scrollTo({ top: el.getBoundingClientRect().top + scrollY + 40, behavior: 'instant' });
        });
        await expect(session).toContainText('Kettlebell swing');
        // The figure's drawn: something on its canvas isn't see-through
        await expect
            .poll(
                () =>
                    page.locator('#session-figure').evaluate((el: HTMLCanvasElement) => {
                        const { data } = el
                            .getContext('2d')!
                            .getImageData(0, 0, el.width, el.height);
                        return data.some((value, i) => i % 4 === 3 && value > 200);
                    }),
                { timeout: 20_000 }
            )
            .toBe(true);

        const name = page.locator('#session-name');
        const figure = page.locator('#session-figure');
        await expect(figure).toHaveAttribute('data-shows', 'kettlebell-swing');
        await session.getByRole('button', { name: 'Done' }).click();
        await expect(name).toHaveText('Rest');
        const skip = session.getByRole('button', { name: 'Skip rest' });
        await expect(skip).toBeFocused();
        await expect(page.locator('#session-count')).toHaveText(/^0:[0-2]\d$/);
        await skip.click();
        await expect(name).toHaveText('Push-up');
        await expect(figure).toHaveAttribute('data-shows', 'push-up', { timeout: 20_000 });
        await session.getByRole('button', { name: 'Done' }).click();
        await expect(name).toHaveText('Plank');
        await expect(figure).toHaveAttribute('data-shows', 'plank', { timeout: 20_000 });

        await session.getByRole('button', { name: 'Pause' }).click();
        await expect(session.getByRole('button', { name: 'Play' })).toBeFocused();
        // All its steps are there to be read out
        await expect(page.locator('.plan__list')).toContainText('Plank.');

        // The last goes on to the swaps, and later the stretches, each done by the figure
        await session.getByRole('button', { name: 'Skip' }).click();
        await expect(page.locator('#swap-title')).toBeInViewport();
        for (const [list, share, shows] of [
            ['#swap', 0.1, 'kettlebell-swing'],
            ['#swap', 0.4, 'kettlebell-romanian-deadlift'],
            ['#swap', 0.1, 'kettlebell-swing'],
            ['#swap', 0.9, 'kettlebell-snatch'],
            ['#cool', 0.1, 'worked'],
            ['#cool', 0.4, 'doorway-chest-stretch'],
            ['#cool', 0.9, 'downward-dog'],
            ['#cool', 0.4, 'doorway-chest-stretch'],
        ] as const) {
            await page.locator(list).evaluate((el, at) => {
                const { top, height } = el.getBoundingClientRect();
                scrollTo({
                    top: top + scrollY + (height - innerHeight) * at,
                    behavior: 'instant',
                });
            }, share);
            await expect(page.locator(`${list}-figure`)).toHaveAttribute('data-shows', shows, {
                timeout: 20_000,
            });
        }

        await page.locator('#session').evaluate((el) => {
            scrollTo({ top: el.getBoundingClientRect().top + scrollY + 40, behavior: 'instant' });
        });
        await expect(name).toHaveText('Kettlebell swing');
        expect(await axeViolations(page)).toEqual([]);
    });
});

test.describe('someone new, with motion', () => {
    test.use({ onboarding: 'show', reducedMotion: 'no-preference' });

    test('REG-SAL-05 its parts come in as they are scrolled to, and stay (SAL-1)', async ({
        page,
    }) => {
        await withoutScenes(page);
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

test.describe('the cards that tilt, with motion', () => {
    test.use({ onboarding: 'show', reducedMotion: 'no-preference' });

    test('REG-SAL-07 tilt towards the mouse, or with the scroll on a phone (SAL-1)', async ({
        page,
        isMobile,
    }) => {
        await withoutScenes(page);
        await page.goto('/');
        const screen = page.locator('.beat__holds');
        const tilt = () =>
            screen.locator('.tilt').evaluate((el: HTMLElement) => el.style.transform);
        const middleAt = (share: number) =>
            screen.evaluate((el, at) => {
                const { top, height } = el.getBoundingClientRect();
                const middle = top + scrollY + height / 2;
                scrollTo({ top: middle - innerHeight * at, behavior: 'instant' });
            }, share);
        await middleAt(0.5);
        if (isMobile) {
            await middleAt(0.8);
            await expect.poll(tilt).toMatch(/rotateX\([1-9]/);
            await middleAt(0.2);
            await expect.poll(tilt).toMatch(/rotateX\(-[1-9]/);
            return;
        }
        const { x, y, width, height } = (await screen.boundingBox())!;
        await page.mouse.move(x + width * 0.9, y + height * 0.3);
        await expect.poll(tilt).toMatch(/rotateX\([1-9].*rotateY\([1-9]/);
        await page.mouse.move(x + width * 0.1, y + height * 0.7);
        await expect.poll(tilt).toMatch(/rotateX\(-[1-9].*rotateY\(-[1-9]/);
        await page.mouse.move(5, 5);
        await expect.poll(tilt).toBe('');
    });
});

test.describe('with reduced motion', () => {
    test.use({ onboarding: 'show' });

    test('REG-SAL-06 everything is there, and nothing moves (SAL-1)', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Why I made it' })).toHaveCSS(
            'opacity',
            '1'
        );
        // The workout's listed, rather than run by the scroll
        await expect(page.locator('#session')).toBeHidden();
        await expect(page.locator('.plan__list > li')).toHaveCount(4);
        for (const part of [
            '.plan__list > li',
            '.swap__list li',
            '.wheel li',
            '.cool__list li',
            '.week__card',
        ]) {
            for (const each of await page.locator(part).all()) {
                await expect(each).toBeVisible();
                await expect(each).toHaveCSS('opacity', '1');
            }
        }
        await page.locator('.beat__card').scrollIntoViewIfNeeded();
        await expect(page.locator('.beat__card')).toHaveCSS('transform', 'none');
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
