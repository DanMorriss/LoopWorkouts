import type { Locator, Page } from '@playwright/test';
import { axeViolations } from './axe';
import {
    expect,
    reps,
    rest,
    run,
    seed,
    sets,
    test,
    timed,
    workout,
    type Settings,
} from './fixtures';
import { CreatePage } from './create-page';
import { LibraryPage, openFilters } from './library-page';
import { frames, WorkoutPage } from './workout-page';

// Accessibility at the level of whole journeys (accessibility.md): REG-A11Y in
// docs/regression-tests.md. a11y.spec.ts (Vitest) runs axe over every state of each component;
// these run it once on each page of the real app, and check focus, keys and announcements.

const legs = workout('Legs', {
    steps: [reps(10, 'Back squat', { exercise: 'back-squat', weight: 60 }), rest(5)],
    repeats: 2,
});
const intervals = workout('Intervals', {
    steps: [timed(30, 'Plank', 'plank'), rest(10)],
    repeats: 2,
});
const data = {
    ...seed.workouts([legs, intervals]),
    ...seed.history([
        run(legs, '2026-11-10T18:00', {
            sets: sets('back-squat', 'Back squat', [10, 60], [10, 60]),
        }),
    ]),
    ...seed.plan({ mon: ['legs'], wed: ['intervals'] }),
};

/** Checks the page with axe, naming it in the report. */
async function noViolations(page: Page, name: string) {
    expect(await axeViolations(page), `axe on ${name}`).toEqual([]);
}

for (const theme of ['dark', 'light'] as const) {
    test.describe(`axe, ${theme}`, () => {
        test.use({ storage: { ...data, ...seed.settings({ theme } as Partial<Settings>) } });

        test(
            `REG-A11Y-01 axe on each main page, ${theme}`,
            { tag: '@p1' },
            async ({ app, page }) => {
                test.setTimeout(180_000);
                const pages: [string, string][] = [
                    ['/home', 'Today with a week'],
                    ['/plan', 'Plan'],
                    ['/library', 'Workouts'],
                    ['/library/legs', "a workout's details"],
                    ['/history', 'Progress'],
                    ['/history?tab=time', "Progress's time"],
                    ['/history?tab=muscles', "Progress's muscles"],
                    ['/history?tab=exercises', "Progress's exercises"],
                    ['/history?tab=log', "Progress's log"],
                    ['/exercises', 'Exercises'],
                    ['/exercises/back-squat', "an exercise's page"],
                    ['/exercises/back-squat?tab=muscles', "an exercise's muscles"],
                    ['/exercises/back-squat?tab=progress', "an exercise's progress"],
                    ['/ready-made-plans', 'Ready-made plans'],
                    ['/account', 'You'],
                    ['/account/profile', 'Profile'],
                    ['/account/weights', 'Weights'],
                    ['/account/sync', 'Sign in'],
                    ['/account/membership', 'Membership'],
                    ['/account/backup', 'Backup and import'],
                    ['/account/leaving', 'Clear this device'],
                    ['/account/about', 'About and legal'],
                    ['/settings', 'Settings'],
                    ['/help', 'Help'],
                ];
                for (const [path, name] of pages) {
                    await app.goto(path);
                    await noViolations(page, name);
                }

                await app.goto('/plan');
                await page.getByRole('tab', { name: /^Thursday/ }).click();
                await page.getByRole('button', { name: 'Add a workout to Thursday' }).click();
                await expect(page.getByRole('dialog', { name: 'Plan on Thursday' })).toBeVisible();
                await noViolations(page, "Plan's Add dialog");

                await app.goto('/setup?editId=legs');
                await new CreatePage(page).open(1);
                await noViolations(page, 'Create with an open step');

                const run = new WorkoutPage(page);
                await app.goto('/library');
                await run.startFromLibrary('Intervals');
                await noViolations(page, 'the workout page running');
                await run.pause.click();
                await noViolations(page, 'the workout page paused');
                await run.end.click();
                await expect(run.summary).toBeVisible();
                await noViolations(page, 'the summary');
                await run.summaryDone.click();
                await app.tab('Workouts').click();
                await run.startFromLibrary('Legs');
                await expect(run.done).toBeVisible();
                await noViolations(page, 'the workout page on a rep step');
            }
        );
    });

    test.describe(`axe on a new device, ${theme}`, () => {
        test.use({
            onboarding: 'show',
            // The theme picked, on a device not yet set up (setup's due, as the welcome screen
            // leaves it)
            storage: { ...seed.settings({ theme } as Partial<Settings>), setup: 'due' },
        });

        test(
            `REG-A11Y-01 axe on the welcome screen and the setup, ${theme}`,
            { tag: '@p1' },
            async ({ app, page }) => {
                await app.goto('/welcome');
                await noViolations(page, 'the welcome screen');
                await page.getByRole('button', { name: 'Start without an account' }).click();
                await expect(page.getByText('Question 1 of 7')).toBeVisible();
                await noViolations(page, 'a setup question');
                await page.getByRole('button', { name: 'Skip for now' }).click();
                await page.getByRole('button', { name: 'Skip tour' }).click();
                await expect(
                    page.getByRole('region', { name: 'Suggested next workout' })
                ).toBeVisible();
                await noViolations(page, "Today, a new user's suggestions");
            }
        );
    });
}

/**
 * Checks a dialog the keyboard opens from `opener`: focus starts on `first`, Tab stays inside it,
 * and Escape, ‹ Back and a tap outside (where there's an outside: a phone shows some full screen)
 * each close it with focus back on `opener`. An opener in a ⋮ menu is given with its `menu`
 * button, which opens it first and which focus comes back to, as the menu has closed.
 */
async function checkDialog(
    page: Page,
    opener: Locator,
    dialog: Locator,
    first: Locator,
    menu?: Locator
) {
    const open = async () => {
        if (menu) {
            await menu.focus();
            await page.keyboard.press('Enter');
        }
        await opener.focus();
        await page.keyboard.press('Enter');
        await expect(dialog).toBeVisible();
    };
    const returnsTo = menu ?? opener;
    await open();
    await expect(first).toBeFocused();
    for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect(
            await dialog.evaluate((el) => el.contains(document.activeElement)),
            'focus stays in the dialog'
        ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(returnsTo).toBeFocused();

    await open();
    await dialog.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(returnsTo).toBeFocused();

    await open();
    const box = await dialog.boundingBox();
    if (box && box.y > 10) {
        await page.mouse.click(5, 5);
        await expect(dialog).toBeHidden();
        await expect(returnsTo).toBeFocused();
    }
}

test.describe('dialogs', () => {
    const goblets = run('builtin:goblet-squat', '2026-11-04T18:00', {
        title: 'At home',
        sets: sets('goblet-squat', 'Goblet squat', [10, 24]),
    });
    test.use({ storage: { ...data, ...seed.history([goblets]) } });

    test("REG-A11Y-02 dialogs: Plan's Add", { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/plan');
        await page.getByRole('tab', { name: /^Thursday/ }).click();
        const plan = page.getByRole('dialog', { name: 'Plan on Thursday' });
        await checkDialog(
            page,
            page.getByRole('button', { name: 'Add a workout to Thursday' }),
            plan,
            plan.getByRole('heading', { name: 'Plan on Thursday' })
        );
    });

    test(
        "REG-A11Y-02 dialogs: an exercise's Add to workout",
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/exercises/back-squat');
            const add = page.getByRole('dialog', { name: 'Add Back squat to' });
            await checkDialog(
                page,
                page.getByRole('button', { name: 'Add to workout' }).first(),
                add,
                add.getByRole('heading', { name: 'Add Back squat to' })
            );
        }
    );

    test("REG-A11Y-02 dialogs: Create's Details", { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/setup?editId=legs');
        const create = new CreatePage(page);
        await create.open(1);
        const details = page.getByRole('dialog', { name: 'Back squat' });
        await checkDialog(
            page,
            page.getByRole('button', { name: 'Details of Back squat' }),
            details,
            details.getByRole('heading', { name: 'Back squat' }),
            create.menu(1)
        );
    });

    test("REG-A11Y-02 dialogs: Create's Swap", { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/setup?editId=legs');
        const create = new CreatePage(page);
        await create.open(1);
        const swap = page.getByRole('dialog', { name: 'Swap Back squat' });
        await checkDialog(
            page,
            page.getByRole('button', { name: 'Swap Back squat' }),
            swap,
            swap.getByRole('heading', { name: 'Swap Back squat' }),
            create.menu(1)
        );
    });

    test("REG-A11Y-02 dialogs: Create's Browse", { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/setup?editId=legs');
        await new CreatePage(page).open(1);
        const browse = page.getByRole('dialog', { name: 'Browse exercises' });
        await checkDialog(
            page,
            page.getByRole('button', { name: 'Browse exercises for step 1' }),
            browse,
            browse.getByRole('heading', { name: 'Browse exercises' })
        );
    });

    test('REG-A11Y-02 dialogs: the details mid-workout', { tag: '@p1' }, async ({ app, page }) => {
        // Escape closes the details without pausing or resuming the run
        const run = new WorkoutPage(page);
        await app.goto('/library');
        await run.startFromLibrary('Legs');
        const details = page.getByRole('dialog', { name: 'Back squat' });
        await checkDialog(
            page,
            run.exercise('Back squat'),
            details,
            details.getByRole('heading', { name: 'Back squat' })
        );
        await expect(run.done).toBeVisible();
        await expect(run.resume).toHaveCount(0);
    });

    test(
        'REG-A11Y-02 dialogs: the Discard dialog starts on Keep editing',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/setup?editId=legs');
            await new CreatePage(page).title.fill('Legs 2');
            await app.backLink(/./).click();
            const discard = page.getByRole('alertdialog', { name: 'Discard your changes?' });
            await expect(discard.getByRole('button', { name: 'Keep editing' })).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(discard).toBeHidden();
        }
    );
});

test.describe('only a keyboard', () => {
    const push = workout('Push', {
        steps: [reps(10, 'Push-ups', { exercise: 'push-up' }), rest(30)],
        repeats: 2,
    });
    test.use({ storage: seed.workouts([push]) });

    test('REG-A11Y-03 a workout with only a keyboard', { tag: '@p1' }, async ({ app, page }) => {
        const run = new WorkoutPage(page);
        await app.goto('/library');
        await page.getByRole('button', { name: 'Start Push', exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL('/workout');
        await expect(run.done).toBeVisible();

        // Space is Done on a rep step; in a rest it pauses, and Escape resumes
        await page.keyboard.press('Space');
        await expect(run.face).toContainText('Rest');
        await page.keyboard.press('Space');
        await expect(run.resume).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(run.pause).toBeFocused();

        // With nothing focused (a focused button takes Space itself), Shift+Space does nothing
        // (a held Space is a fixme below)
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.press('Shift+Space');
        await expect(run.pause).toBeVisible();

        // On the reps wheel, the arrows change it and Space doesn't press Done
        await run.wait(30_500);
        await expect(run.done).toBeVisible();
        const wheel = run.wheel('reps');
        await wheel.focus();
        // A wheel just shown scrolls to its value a frame later, which would undo the key
        await frames(page, 2);
        await page.keyboard.press('ArrowUp');
        await expect(wheel).toHaveAttribute('aria-valuenow', '11');
        await page.keyboard.press('Space');
        await expect(run.done).toBeVisible();
        await expect(run.summary).toHaveCount(0);
    });
});

test.describe('a held Space', () => {
    test.use({ storage: seed.workouts([intervals]) });

    test('REG-A11Y-03 a held Space toggles once', { tag: '@p1' }, async ({ app, page }) => {
        const run = new WorkoutPage(page);
        await app.goto('/library');
        await run.startFromLibrary('Intervals');
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        await expect(run.resume).toBeVisible();
    });
});

test.describe('reduced motion', () => {
    const twenty = workout('Twenty', { steps: [timed(20), rest(10)], repeats: 2 });
    test.use({ storage: seed.workouts([twenty]) });

    /** The animations running that repeat for ever, by their names. */
    const looping = (page: Page) =>
        page.evaluate(() =>
            document
                .getAnimations()
                .filter((animation) => animation.effect?.getTiming().iterations === Infinity)
                .filter((animation) => animation.playState === 'running')
                .map((animation) => (animation as CSSAnimation).animationName ?? 'animation')
        );

    test('REG-A11Y-04 reduced motion: nothing loops', { tag: '@p2' }, async ({ app, page }) => {
        const run = new WorkoutPage(page);
        await app.goto('/library');
        await run.startFromLibrary('Twenty');
        await run.wait(16_000);
        expect(await looping(page)).toEqual([]);
        await run.wait(5_000);
        await expect(run.face).toContainText('Rest');
        expect(await looping(page)).toEqual([]);
    });

    test.describe('with motion', () => {
        test.use({ reducedMotion: 'no-preference' });

        test(
            'REG-A11Y-04 without reduced motion, "Next:" pulses near the end',
            { tag: '@p2' },
            async ({ app, page }) => {
                const run = new WorkoutPage(page);
                await app.goto('/library');
                await run.startFromLibrary('Twenty');
                await run.wait(18_000);
                await expect.poll(() => looping(page)).not.toEqual([]);
            }
        );
    });
});

test.describe('what screen readers hear', () => {
    const three = workout('Three', { steps: [timed(20), rest(10)], repeats: 3 });
    test.use({ storage: seed.workouts([three]) });

    test(
        'REG-A11Y-05 what screen readers hear during a run',
        { tag: '@p2' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Three');
            await run.wait(25_000);
            await run.wait(10_000);
            await run.pause.click();
            await run.resume.click();
            await run.wait(55_000);
            await expect(run.summary).toBeVisible();

            const heard = (await app.announcements()).filter((text) =>
                /round|Rest|Paused|Finished|finished/.test(text)
            );
            expect(heard).toEqual(
                expect.arrayContaining([
                    expect.stringMatching(/round 1 of 3/),
                    expect.stringMatching(/^Rest/),
                    expect.stringMatching(/round 2 of 3/),
                    'Paused',
                    expect.stringMatching(/last round/),
                ])
            );
            // Not every second: a few lines a phase, not one a tick
            expect((await app.announcements()).length).toBeLessThan(40);
        }
    );
});

test.describe('phone widths', () => {
    const long = workout('Long name', {
        steps: [
            reps(10, 'Single-leg Romanian deadlift', { exercise: 'single-leg-romanian-deadlift' }),
        ],
    });

    for (const [width, height] of [
        [320, 640],
        [390, 844],
    ] as const) {
        for (const theme of ['dark', 'light'] as const) {
            test.describe(`${width} wide, ${theme}`, () => {
                test.use({
                    viewport: { width, height },
                    storage: {
                        ...data,
                        ...seed.workouts([legs, intervals, long]),
                        ...seed.settings({ theme } as Partial<Settings>),
                    },
                });

                test(
                    `REG-A11Y-06 no sideways scroll at ${width}px, ${theme}`,
                    { tag: '@p2' },
                    async ({ app, page, isMobile }) => {
                        test.skip(!isMobile, 'phone widths, on the phone project');
                        for (const path of [
                            '/home',
                            '/plan',
                            '/library',
                            '/library/legs',
                            '/history',
                            '/exercises',
                            '/exercises/back-squat',
                            '/exercises/back-squat?tab=progress',
                            '/account',
                            '/account/profile',
                            '/account/weights',
                            '/account/sync',
                            '/account/membership',
                            '/account/backup',
                            '/account/leaving',
                            '/account/about',
                            '/settings',
                            '/setup?editId=legs',
                        ]) {
                            await app.goto(path);
                            const sideways = await page.evaluate(
                                () => document.documentElement.scrollWidth - window.innerWidth
                            );
                            expect(sideways, `sideways scroll on ${path}`).toBeLessThanOrEqual(0);
                        }
                        const run = new WorkoutPage(page);
                        await app.goto('/library');
                        await run.startFromLibrary('Long name');
                        const sideways = await page.evaluate(
                            () => document.documentElement.scrollWidth - window.innerWidth
                        );
                        expect(sideways, 'sideways scroll on the workout page').toBeLessThanOrEqual(
                            0
                        );
                    }
                );
            });
        }
    }

    test.describe('touch targets', () => {
        test.use({ storage: data });

        test(
            'REG-A11Y-06 small controls take a press 44px across',
            { tag: '@p2' },
            async ({ app, page }) => {
                /** Whether a press `offset` px from the control's middle, each way, still hits it. */
                const hitAcross = (control: Locator, offset = 20) =>
                    control.evaluate((el, d) => {
                        const box = el.getBoundingClientRect();
                        const x = box.left + box.width / 2;
                        const y = box.top + box.height / 2;
                        return [
                            [x - d, y],
                            [x + d, y],
                            [x, y - d],
                            [x, y + d],
                        ].every(([px, py]) => {
                            const hit = document.elementFromPoint(px, py);
                            return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
                        });
                    }, offset);

                await app.goto('/setup?editId=legs');
                const pill = page.getByRole('button', { name: 'Reps, change type of step 1' });
                expect(await hitAcross(pill), 'the step-kind pill').toBe(true);

                const run = new WorkoutPage(page);
                await app.goto('/library');
                const filters = await openFilters(page);
                const chip = filters.getByRole('button', { name: 'Push', exact: true });
                await expect(chip).toBeInViewport({ ratio: 1 });
                expect(await hitAcross(chip, 21), "a filter's chip").toBe(true);
                await page.keyboard.press('Escape');
                await expect(filters).toBeHidden();
                await run.startFromLibrary('Legs');
                const name = run.exercise('Back squat');
                expect(await hitAcross(name), "the step's name").toBe(true);
            }
        );
    });

    test.describe('at 200% text', () => {
        test.use({ viewport: { width: 360, height: 780 }, storage: data });

        test.beforeEach(async ({ page, isMobile }) => {
            test.skip(!isMobile, 'phone widths, on the phone project');
            // The browser's text size at 200%, as rem follows it
            await page.addInitScript(() =>
                document.addEventListener('DOMContentLoaded', () => {
                    document.documentElement.style.fontSize = '200%';
                })
            );
        });

        /** Each one's box, which none of the others' may overlap or leave the screen. */
        const apart = (items: Locator) =>
            items.evaluateAll((els) => {
                const boxes = els.map((el) => el.getBoundingClientRect());
                const overlapping = boxes.some((a, i) =>
                    boxes.some(
                        (b, j) =>
                            i < j &&
                            a.left < b.right - 1 &&
                            b.left < a.right - 1 &&
                            a.top < b.bottom - 1 &&
                            b.top < a.bottom - 1
                    )
                );
                const offScreen = boxes.some(
                    (box) => box.left < 0 || box.right > window.innerWidth
                );
                return !overlapping && !offScreen;
            });

        test(
            'REG-A11Y-07 rows that run out of room change shape, rather than overlap',
            { tag: '@p2' },
            async ({ app, page }) => {
                // Today's week, in two rows (each day's date and ring, which spill out of a day
                // too narrow for them), and Start under its workout, on the screen
                await app.goto('/home');
                const days = page.getByRole('tablist', { name: 'Days of this week' });
                expect(await apart(days.locator('.week-day__date')), "Today's dates").toBe(true);
                expect(await apart(days.locator('.week-day__ring')), "Today's rings").toBe(true);
                const start = page.getByRole('button', { name: 'Start Intervals' });
                expect(await apart(start), 'Start').toBe(true);

                // Workouts' All, Training and Stretches, in a list
                await app.goto('/library');
                await new LibraryPage(page).openFilters();
                const kinds = page.locator('app-library-filters-sheet .segmented__label');
                expect(await apart(kinds), 'All, Training and Stretches').toBe(true);

                // The Privacy notice's On this page, in one column
                await app.goto('/privacy');
                const contents = page.getByRole('navigation', { name: 'On this page' });
                expect(await apart(contents.getByRole('link')), 'On this page').toBe(true);
            }
        );

        test(
            "REG-A11Y-07 Create's steps stay inside their cards",
            { tag: '@p2' },
            async ({ app, page }) => {
                // A closed step's amount, and an open one's chevron and ⋮, inside its card
                await app.goto('/setup?editId=legs');
                const create = new CreatePage(page);
                const inside = (n: number) =>
                    create.stepRow(n).evaluate((row) => {
                        const card = row.getBoundingClientRect();
                        return [...row.querySelectorAll('.step__header *')].every(
                            (el) => el.getBoundingClientRect().right <= card.right
                        );
                    });
                expect(await inside(1), "a closed step's amount").toBe(true);
                expect(await inside(2), "a closed rest's time").toBe(true);
                await create.stepRow(1).locator('.step__toggle').click();
                await expect(create.field(1, 'Reps')).toBeVisible();
                expect(await inside(1), "an open step's buttons").toBe(true);

                // Reps and Weight's boxes level, though Weight (kg) takes two lines
                const tops = await create
                    .stepRow(1)
                    .locator('.picker-row')
                    .first()
                    .locator('app-wheel-picker')
                    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
                expect(tops).toHaveLength(2);
                expect(Math.abs(tops[0] - tops[1]), 'Reps and Weight').toBeLessThanOrEqual(1);
            }
        );

        test.describe('with motion', () => {
            test.use({ reducedMotion: 'no-preference' });

            test("REG-A11Y-07 the demo's Turn and Pause", { tag: '@p2' }, async ({ app, page }) => {
                await app.goto('/exercises/push-up');
                await expect(page.getByRole('button', { name: 'Turn the figure' })).toBeVisible({
                    timeout: 15_000,
                });
                const controls = page.locator('.demo__controls button');
                await expect(controls).toHaveCount(2);
                expect(await apart(controls), 'Turn and Pause').toBe(true);
            });
        });

        test(
            'REG-A11Y-07 the workout page: Up next clear of the controls, the words on the face',
            { tag: '@p2' },
            async ({ app, page }) => {
                const run = new WorkoutPage(page);
                await app.goto('/library');
                await run.startFromLibrary('Legs');
                const box = async (selector: string) =>
                    (await page.locator(selector).first().boundingBox())!;
                const card = await box('app-up-next-card');
                const controls = await box('app-workout-controls');
                expect(card.y + card.height, 'Up next over the controls').toBeLessThanOrEqual(
                    controls.y
                );
                // Last time, the lowest thing on the face, still on it
                const ring = await box('.workout-ring');
                await expect(page.locator('.workout-face__last-time')).toBeVisible();
                const last = await box('.workout-face__last-time');
                expect(last.y + last.height, 'last time').toBeLessThanOrEqual(ring.y + ring.height);
            }
        );

        test.describe('with a long name after a rest', () => {
            const long = workout('Long name', {
                steps: [reps(10, 'Single-leg Romanian deadlift'), rest(5)],
                repeats: 2,
            });
            test.use({ storage: seed.workouts([long]) });

            test(
                'REG-A11Y-07 the workout page: Up next clear of the controls',
                { tag: '@p2' },
                async ({ app, page }) => {
                    await app.goto('/library');
                    await new WorkoutPage(page).startFromLibrary('Long name');
                    const card = page.locator('app-up-next-card');
                    await expect(card).toContainText('Then Single-leg Romanian deadlift');
                    const { y, height } = (await card.boundingBox())!;
                    const controls = await page.locator('app-workout-controls').boundingBox();
                    expect(y + height).toBeLessThanOrEqual(controls!.y);
                }
            );
        });

        test(
            "REG-A11Y-07 the tour's card leaves what it's about in sight",
            { tag: '@p2' },
            async ({ app, page }) => {
                await app.goto('/help');
                await page.getByRole('button', { name: 'Tour of the app' }).click();
                const card = page.getByRole('dialog');
                await expect(card).toContainText('1 of 7');
                // The stop's part and its tab, the first over the card
                const lights = page.locator('.tour__light');
                await expect(lights).toHaveCount(2);
                const part = (await lights.first().boundingBox())!;
                expect(part.y + part.height).toBeLessThanOrEqual((await card.boundingBox())!.y);
                // With room for a few of its words
                const words = (await card.locator('.tour__text').boundingBox())!;
                expect(words.height).toBeGreaterThan(130);
                await card.getByRole('button', { name: 'Next' }).click();
                await expect(card).toContainText('2 of 7');
                expect(await apart(card.getByRole('button')), 'Skip, Back and Next').toBe(true);
            }
        );
    });
});
