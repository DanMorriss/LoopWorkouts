import { expect, rest, seed, test, timed, workout } from './fixtures';
import { HistoryPage } from './history-page';
import { openFilters } from './library-page';
import { setWheel, WorkoutPage } from './workout-page';

// Onboarding and getting about the app (home-and-navigation.md): REG-NAV in
// docs/regression-tests.md. welcome.e2e.ts has the smoke test of the same first steps.

test.describe('a device new to the app', () => {
    test.use({ onboarding: 'show' });

    test(
        'REG-NAV-01 first visit: the welcome screen, then the setup',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/home');
            await expect(page).toHaveURL('/welcome');
            await expect(
                page.getByRole('heading', { name: 'Keep your workouts on every device' })
            ).toBeVisible();
            await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
            await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
            await expect(page.getByRole('button', { name: 'Email me a code' })).toBeVisible();
            await expect(app.tabBar).toBeHidden();
            expect(await app.storageItem('setup')).toBe('due');

            await page.getByRole('button', { name: 'Start without an account' }).click();
            await expect(page).toHaveURL('/welcome/setup');
            expect(await app.storageItem('welcomed')).toBe('guest');
            await expect(page.getByText('Question 1 of 7')).toBeVisible();
            await expect(
                page.getByRole('heading', { name: 'What should we call you?' })
            ).toBeFocused();
            await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
            await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
            await expect(page.getByRole('button', { name: 'Skip for now' })).toBeVisible();
            await expect(app.tabBar).toBeHidden();
        }
    );

    test(
        'REG-NAV-01 a deep link opens its page, not the welcome screen',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/exercises/back-squat');
            await expect(page).toHaveURL('/exercises/back-squat');
            await expect(app.heading('Back squat')).toBeVisible();
        }
    );

    test(
        'REG-NAV-02 the setup, answered all the way through',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/home');
            await page.getByRole('button', { name: 'Start without an account' }).click();
            const next = page.getByRole('button', { name: 'Next' });
            const skip = page.getByRole('button', { name: 'Skip for now' });
            const place = async () => [await next.boundingBox(), await skip.boundingBox()];

            await page.getByRole('textbox', { name: 'Your name' }).fill('Sam');
            const first = await place();
            // Enter is Next
            await page.getByRole('textbox', { name: 'Your name' }).press('Enter');

            await expect(page.getByText('Question 2 of 7')).toBeVisible();
            await expect(
                page.getByRole('heading', { name: 'What do you train for?' })
            ).toBeFocused();
            // Next and Skip for now stay put from question to question
            expect(await place()).toEqual(first);
            await page.getByRole('radio', { name: /^Fitness/ }).check();
            await next.click();

            await expect(page.getByText('Question 3 of 7')).toBeVisible();
            await expect(page.getByRole('heading', { name: 'Where do you train?' })).toBeFocused();
            // Each question starts on an answer
            await expect(page.getByRole('radio', { name: /^At home/ })).toBeChecked();
            await next.click();

            await expect(
                page.getByRole('heading', { name: 'What equipment do you have?' })
            ).toBeFocused();
            await page.getByRole('button', { name: 'Kettlebell', exact: true }).click();
            // With a kettlebell, its weight is asked too
            await expect(page.getByText('Question 4 of 8')).toBeVisible();
            await next.click();

            await expect(page.getByText('Question 5 of 8')).toBeVisible();
            await page.getByRole('radio', { name: 'Female' }).check();
            await next.click();

            await expect(page.getByText('Question 6 of 8')).toBeVisible();
            await expect(
                page.getByRole('heading', { name: 'Do you lift in kilograms or pounds?' })
            ).toBeFocused();
            await expect(page.getByRole('radio', { name: /^Kilograms/ })).toBeChecked();
            await next.click();

            // In the unit just picked; Enter saves it and goes on
            await expect(
                page.getByRole('heading', { name: 'What does your kettlebell weigh?' })
            ).toBeFocused();
            const kettlebell = page.getByRole('spinbutton', { name: 'Kettlebell in kilograms' });
            await setWheel(kettlebell, 16, 0.5);
            await kettlebell.press('Enter');

            // Optional, in the unit just picked; the last question, so Enter saves it and is Done
            await expect(page.getByText('Question 8 of 8')).toBeVisible();
            await expect(page.getByRole('heading', { name: 'What do you weigh?' })).toBeFocused();
            await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
            const weight = page.getByRole('spinbutton', { name: 'Body weight in kilograms' });
            await setWheel(weight, 72.5, 0.5);
            await weight.press('Enter');

            // No week to plan: a first workout for Fitness with a kettlebell, now or later
            await expect(page.getByRole('heading', { name: "You're all set, Sam" })).toBeFocused();
            await expect(page.getByText('Tabata', { exact: true })).toBeVisible();
            await expect(page.getByRole('button', { name: 'Start Tabata now' })).toBeVisible();
            await page.getByRole('button', { name: 'Later' }).click();

            await expect(page).toHaveURL('/home');
            await expect(app.heading('Good morning, Sam')).toBeVisible();
            await expect(app.undoBar).toContainText(
                "You're all set, Sam. Change any of it on You."
            );
            await expect(app.undo).toHaveCount(0);
            expect(await app.storageItem('setup')).toBeNull();
            const settings = JSON.parse((await app.storageItem('settings'))!);
            expect(settings.bodyWeight).toBe(72.5);
            expect(settings.kettlebellWeight).toBe(16);
            // Today suggests the same workout first, with nothing planned, and that's all it
            // asks: the tour waits till the app's next opened (NAV-8)
            await expect(
                page
                    .getByRole('region', { name: 'Suggested next workout' })
                    .getByRole('button', { name: 'Start Tabata' })
            ).toBeVisible();
            await expect(page.getByRole('region', { name: 'This week' })).toHaveCount(0);
            await expect(page.getByRole('link', { name: 'Plan your week' })).toBeVisible();
            const tourOffer = page.getByRole('region', { name: 'New here? Take a 1-minute tour' });
            await expect(tourOffer).toHaveCount(0);

            await app.reload();
            await expect(page).toHaveURL('/home');
            await expect(tourOffer).toBeVisible();
            await app.tab('You').click();
            await page.getByRole('link', { name: /^Profile/ }).click();
            const profile = page.getByRole('main');
            await expect(profile.getByRole('textbox', { name: 'Name' })).toHaveValue('Sam');
            await expect(profile.getByRole('radio', { name: 'Female' })).toBeChecked();
            await expect(profile.getByRole('radio', { name: 'Fitness' })).toBeChecked();
            await expect(
                profile.getByRole('spinbutton', { name: /^Sets a week per muscle/ })
            ).toHaveAttribute('aria-valuenow', '6');
            await app.backLink('You').click();
            await page.getByRole('link', { name: /^Weights/ }).click();
            await expect(page.getByRole('radio', { name: 'Kilograms (kg)' })).toBeChecked();

            await app.tab('Exercises').click();
            const filters = await openFilters(page);
            await expect(filters.getByRole('switch', { name: 'Only what I have' })).toBeChecked();
            await expect(
                filters.getByRole('button', { name: 'My equipment: 1 piece' })
            ).toBeVisible();
        }
    );

    test('REG-NAV-03 skipping the setup', { tag: '@p2' }, async ({ app, page }) => {
        await app.goto('/home');
        await page.getByRole('button', { name: 'Start without an account' }).click();
        await page.getByRole('button', { name: 'Skip for now' }).click();

        await expect(page).toHaveURL('/home');
        await expect(app.heading('Good morning')).toBeVisible();
        await expect(app.undoBar).toBeHidden();
        expect(await app.storageItem('setup')).toBeNull();

        // The tour of the app starts by itself, once
        const tour = page.getByRole('dialog', { name: 'Today' });
        await expect(tour).toContainText('1 of 7');
        await expect(tour.getByRole('heading', { name: 'Today' })).toBeFocused();
        await tour.getByRole('button', { name: 'Skip tour' }).click();
        await expect(tour).toHaveCount(0);
        await expect(app.heading('Good morning')).toBeFocused();

        await app.reload();
        await expect(page).toHaveURL('/home');
        await expect(app.heading('Good morning')).toBeVisible();
        await expect(tour).toHaveCount(0);
        await app.tab('You').click();
        await page.getByRole('link', { name: /^Profile/ }).click();
        const profile = page.getByRole('main');
        await expect(profile.getByRole('textbox', { name: 'Name' })).toHaveValue('');
        await expect(profile.getByRole('radio', { name: 'Male', exact: true })).toBeChecked();
        await expect(profile.getByRole('radio', { name: 'Muscle' })).toBeChecked();
        await app.backLink('You').click();
        await page.getByRole('link', { name: /^Weights/ }).click();
        await expect(page.getByRole('radio', { name: 'Kilograms (kg)' })).toBeChecked();
    });
});

test.describe('a device in use before the welcome screen', () => {
    test.use({
        onboarding: 'show',
        storage: seed.workouts([workout('Legs', { steps: [timed(30)] })]),
    });

    test('REG-NAV-01 opens Today straight away', { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/home');
        await expect(page).toHaveURL('/home');
        await expect(app.tab('Today')).toHaveAttribute('aria-current', 'page');
        expect(await app.storageItem('welcomed')).toBe('guest');
    });
});

test.describe('getting about', () => {
    const legs = workout('Legs', { steps: [timed(30, 'Squats')] });
    test.use({ storage: seed.workouts([legs]) });

    test(
        'REG-NAV-04 tabs, where pages open, and coming back',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/home');
            const tabs = ['Today', 'Workouts', 'Exercises', 'Progress', 'You'];
            await expect(app.tabBar.getByRole('link')).toHaveCount(tabs.length);
            for (const [i, name] of tabs.entries()) {
                await expect(app.tabBar.getByRole('link').nth(i)).toHaveAccessibleName(name);
            }
            await expect(app.tab('Today')).toHaveAttribute('aria-current', 'page');

            // The tab a page is under is marked as the current item on it
            const under = [
                ['/settings', 'You'],
                ['/help', 'You'],
                ['/privacy', 'You'],
                ['/terms', 'You'],
                ['/plan', 'Today'],
                ['/ready-made-plans', 'Today'],
                ['/setup', 'Workouts'],
                ['/library/legs', 'Workouts'],
            ] as const;
            for (const [path, tab] of under) {
                await app.goto(path);
                await expect(app.tab(tab), path).toHaveAttribute('aria-current', 'true');
            }

            // An exercise opens at its top; ‹ Exercises brings the list back where it was
            await app.goto('/exercises');
            const last = page.getByRole('link', { name: /^Zercher squat|^Wall sit/ }).last();
            await last.scrollIntoViewIfNeeded();
            const scrolled = await page.evaluate(() => window.scrollY);
            expect(scrolled).toBeGreaterThan(500);
            await last.click();
            await expect(page).toHaveURL(/\/exercises\/[a-z-]+$/);
            expect(await page.evaluate(() => window.scrollY)).toBe(0);
            await app.backLink('Exercises').click();
            await expect(page).toHaveURL('/exercises');
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled);
            await expect(last).toBeFocused();

            // Another tab opens at its top, from this list part-way down
            await app.tab('Workouts').click();
            await expect(page).toHaveURL('/library');
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

            // The tab you're on takes its page back to the top, keeping its filters
            await app.goto('/exercises?muscles=quads');
            await page.mouse.wheel(0, 1500);
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
            await app.tab('Exercises').click();
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
            await expect(page).toHaveURL('/exercises?muscles=quads');
        }
    );

    test('REG-NAV-04 Skip to tabs, first for a keyboard', { tag: '@p2' }, async ({ app, page }) => {
        await app.goto('/exercises');
        const skip = page.getByRole('link', { name: 'Skip to tabs' });
        await expect(skip).not.toBeInViewport();

        await page.keyboard.press('Tab');
        await expect(skip).toBeFocused();
        await expect(skip).toBeInViewport();
        await page.keyboard.press('Enter');
        await expect(app.tab('Exercises')).toBeFocused();
        await expect(page).toHaveURL('/exercises');
    });

    test(
        "REG-NAV-04 a page keeps its ‹ and title at the top as it's scrolled",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/exercises/back-squat');
            const small = page.locator('app-top-bar').getByText('Back squat');
            await expect(small).toHaveCount(0);

            await page.mouse.wheel(0, 1500);
            await expect(app.heading('Back squat')).not.toBeInViewport();
            await expect(app.backLink('Exercises')).toBeInViewport();
            await expect(small).toBeVisible();

            await app.backLink('Exercises').click();
            await expect(page).toHaveURL('/exercises');
        }
    );

    test.describe('at 320px wide', () => {
        test.use({ viewport: { width: 320, height: 640 } });

        test('REG-NAV-04 each tab is at least 44px wide', { tag: '@p1' }, async ({ app }) => {
            await app.goto('/home');
            for (const tab of ['Today', 'Workouts', 'Exercises', 'Progress', 'You'] as const) {
                const box = await app.tab(tab).boundingBox();
                expect(box!.width, tab).toBeGreaterThanOrEqual(44);
                expect(box!.height, tab).toBeGreaterThanOrEqual(44);
            }
        });
    });
});

test.describe('the run bar', () => {
    const circuit = workout('Circuit', {
        steps: [timed(30, 'Squats', 'bodyweight-squat'), rest(10)],
        repeats: 2,
    });
    test.use({ storage: seed.workouts([circuit]) });

    test(
        'REG-NAV-05 the run bar, and back to the workout',
        { tag: '@p1' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Circuit');
            await expect(app.tabBar).toBeHidden();
            await expect(run.close).toHaveAccessibleName('Back to Workouts');

            await run.close.click();
            await expect(page).toHaveURL('/library');
            // The step, the workout under it, and the time at the right
            const open = app.runBar.getByRole('link');
            await expect(open).toHaveAccessibleName(/^Squats Circuit 00:[23]\d$/);

            await app.runBar.getByRole('button', { name: 'Pause' }).click();
            await expect(open).toHaveAccessibleName(/^Squats Paused · Circuit 00:[23]\d$/);
            await app.runBar.getByRole('button', { name: 'Resume' }).click();
            await expect(app.runBar.getByRole('button', { name: 'Pause' })).toBeVisible();

            // The same from its ⋯, which has what can be done now
            const options = app.runBar.getByRole('button', { name: 'Workout options' });
            const menu = app.runBar.getByRole('group', { name: 'Workout options' });
            await options.click();
            await expect(menu.getByRole('button')).toHaveText([
                /Pause/,
                /Skip step/,
                /End workout/,
            ]);
            await menu.getByRole('button', { name: 'Pause' }).click();
            await expect(options).toBeFocused();
            await options.click();
            await expect(menu.getByRole('button')).toHaveText([/Resume/, /End workout/]);
            await menu.getByRole('button', { name: 'Resume' }).click();
            await expect(menu).toBeHidden();

            // It finishes, and is logged, while another page is open
            await app.tab('Progress').click();
            await page.clock.runFor(80_000);
            await expect(open).toHaveAccessibleName('See how it went Finished · Circuit');
            await expect(app.runBar.getByRole('button', { name: 'Pause' })).toHaveCount(0);
            await page.getByRole('tab', { name: 'Log' }).click();
            const entry = new HistoryPage(page).entry('Circuit');
            await expect(entry).toContainText('2 rounds');

            await open.click();
            await expect(page).toHaveURL('/workout');
            await expect(run.summary).toHaveAccessibleName('Workout finished');
        }
    );

    test(
        'REG-NAV-05 the workout page with nothing running',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/workout');
            await expect(page.getByText('No workout selected.')).toBeVisible();
            await page.getByRole('link', { name: 'Choose a workout' }).click();
            await expect(page).toHaveURL('/library');

            await app.goto('/timer');
            await expect(page).toHaveURL('/workout');
        }
    );
});

test.describe('help', () => {
    test('the tours of the Plan page and Create show examples, gone as they end', async ({
        app,
        page,
    }) => {
        await app.goto('/help');
        await page.getByRole('button', { name: 'Planning your week' }).click();
        await expect(page.getByText('An example week, to show')).toBeVisible();
        const card = page.getByRole('dialog');
        for (const stop of ['1 of 4', '2 of 4', '3 of 4', '4 of 4']) {
            await expect(card).toContainText(stop);
            await expect(page.locator('.tour__light')).toHaveCount(1);
            await card.getByRole('button', { name: /^(Next|Done)$/ }).click();
        }
        await expect(page.getByText('An example week, to show')).toBeHidden();
        await expect(page.getByText('Nothing planned yet.')).toBeVisible();
        expect(await app.storageItem('week-plan')).toBeNull();

        await app.goto('/help');
        await page.getByRole('button', { name: 'Making a workout' }).click();
        const title = page.getByLabel('Workout Title');
        await expect(title).toHaveValue('Upper body');
        // Escape is heard by the card, which takes focus a moment after it shows
        await expect(card.getByRole('heading', { name: 'Make a workout' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(title).toHaveValue('');
        await expect(title).toBeFocused();
        // Nothing to lose, so it leaves without asking
        await app.tab('Today').click();
        await expect(page).toHaveURL('/home');
    });

    test("Help's practice run comes back to its button as its tour ends", async ({ app, page }) => {
        await app.goto('/help');
        const button = page.getByRole('button', { name: 'Running a workout' });
        await button.click();
        const card = page.getByRole('dialog', { name: 'A practice run' });
        await expect(card).toContainText('1 of 6');

        await card.getByRole('button', { name: 'Skip tour' }).click();

        await expect(page).toHaveURL('/help');
        await expect(button).toBeFocused();
    });

    test(
        'REG-NAV-06 Help, its search, and a link to an answer',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/account');
            await page.getByRole('link', { name: /^Help/ }).click();
            await expect(page).toHaveURL('/help');
            await expect(app.heading('Help')).toBeVisible();
            await expect(app.backLink('You')).toBeVisible();
            await expect(app.tab('You')).toHaveAttribute('aria-current', 'true');
            const opened = page.locator('details[open]');
            await expect(opened).toHaveCount(0);

            const search = page.getByRole('searchbox', { name: 'Search help' });
            await search.fill('iphone');
            await expect(page.getByRole('status').filter({ hasText: /answers?$/ })).toHaveText(
                '2 answers'
            );
            await expect(page.getByRole('group')).toHaveCount(2);
            // The best match opened, and kept in the address
            await expect(opened).toHaveCount(1);
            await expect(page).toHaveURL('/help?s=iphone');

            await search.fill('zzzz');
            await expect(
                page.getByText('Nothing matches "zzzz". Try other words, or one of these.')
            ).toBeVisible();
            // The questions asked most, in their place
            await expect(page.getByRole('group')).toHaveCount(4);

            // Following an answer's link, and coming back, finds Help as it was left
            await search.fill('no sound');
            await page.getByRole('link', { name: 'Open Settings' }).first().click();
            await expect(page).toHaveURL('/settings');
            await page.goBack();
            await expect(search).toHaveValue('no sound');
            await expect(page.getByText('Why is there no sound?')).toBeFocused();

            // As the workout page's ? links to one
            await app.goto('/help?q=starts-next-week');
            const question = 'Why does Today say my plan starts next week?';
            const topic = page.getByRole('group').filter({ hasText: question });
            await expect(topic).toHaveAttribute('open', '');
            await expect(topic.getByText(question)).toBeFocused();
        }
    );
});
