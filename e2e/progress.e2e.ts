import { expect, reps, run, seed, sets, test, workout, type LoggedSet } from './fixtures';
import { Finger } from './touch';
import { setWheel, WorkoutPage } from './workout-page';

// Progress (progress.md): REG-PRG in docs/regression-tests.md. The clock is at NOW, Wednesday
// 11 November 2026 at 09:00.

const squat = (count: number, weight: number, round = 0): LoggedSet => ({
    round,
    step: 0,
    name: 'Back squat',
    reps: count,
    weight,
    exerciseId: 'builtin:back-squat',
});

test.describe('muscles worked this week', () => {
    test.use({
        storage: seed.history([
            run('legs', '2026-11-10T10:00', {
                title: 'Legs',
                sets: [
                    squat(10, 60),
                    squat(10, 60, 1),
                    {
                        round: 0,
                        step: 1,
                        name: 'Bench press',
                        reps: 10,
                        weight: 60,
                        exerciseId: 'builtin:bench-press',
                    },
                ],
            }),
            run('core', '2026-11-02T10:00', {
                title: 'Core',
                sets: [
                    { round: 0, step: 0, name: 'Plank', seconds: 45, exerciseId: 'builtin:plank' },
                ],
            }),
        ]),
    });

    test('REG-PRG-01 muscles worked this week', { tag: '@p2' }, async ({ app, page }) => {
        await app.goto('/history?tab=muscles');
        const muscles = page.getByRole('region', { name: 'Muscles worked this week' });
        // What the bars are, behind the ⓘ
        const tip = muscles.getByRole('tooltip');
        await expect(tip).toBeHidden();
        await muscles.getByRole('button', { name: 'About sets per muscle' }).click();
        await expect(tip).toContainText('The line is the sets a week to aim for');
        // Clear of the tab bar, however low on the screen it's opened
        const tipBox = (await tip.boundingBox())!;
        const barsBox = (await page.locator('.bottom-bars').boundingBox())!;
        expect(tipBox.y + tipBox.height).toBeLessThanOrEqual(barsBox.y);
        await page.keyboard.press('Escape');
        await expect(tip).toBeHidden();
        const bars = muscles
            .getByRole('list', { name: 'Sets per muscle this week' })
            .getByRole('listitem');
        await expect(bars).toHaveCount(16);
        await expect(bars.nth(0)).toContainText(/^Glutes.*2 sets, under 10$/);
        await expect(bars.nth(1)).toContainText(/^Quads.*2 sets, under 10$/);
        await expect(bars.nth(2)).toContainText(/^Adductors.*1 set, under 4$/);
        // The plank 9 days ago doesn't count
        await expect(bars.filter({ hasText: /^Abs/ })).toContainText('0 sets, under 10');

        // Training for Fitness, the aims come down; set to 2 sets a week, the glutes reach it
        await app.goto('/account/profile');
        await page.getByRole('radio', { name: 'Fitness' }).check();
        const sets = page.getByRole('spinbutton', { name: /^Sets a week per muscle/ });
        await expect(sets).toHaveAttribute('aria-valuenow', '6');
        await app.goto('/history?tab=muscles');
        await expect(bars.nth(0)).toContainText(/^Glutes.*2 sets, under 6$/);
        await app.goto('/account/profile');
        await sets.focus();
        await page.keyboard.press('Home');
        await expect(sets).toHaveAttribute('aria-valuenow', '2');
        await app.goto('/history?tab=muscles');
        await expect(bars.nth(0)).toContainText(/^Glutes.*2 sets, 2 reached$/);
        await expect(bars.nth(2)).toContainText(/^Adductors.*1 set, 1 reached$/);
    });

    test(
        'REG-PRG-08 a muscle picked on Progress, and its exercises',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/history?tab=muscles');
            const muscles = page.getByRole('region', { name: 'Muscles worked this week' });
            const quadsBar = muscles.getByRole('button', { name: /^Quads \d/ });
            await expect(muscles.getByText('Tap a muscle to find exercises for it')).toBeVisible();

            await quadsBar.click();
            await expect(quadsBar).toHaveAttribute('aria-pressed', 'true');

            // Its exercises, with ‹ Progress back
            await muscles.getByRole('link', { name: 'Exercises for Quads' }).click();
            await expect(page).toHaveURL(/\/exercises\?muscles=quads&from=history$/);
            await page.getByRole('link', { name: 'Progress' }).first().click();
            await expect(page).toHaveURL('/history?tab=muscles');
            await expect(quadsBar).toBeVisible();
        }
    );
});

test.describe("an exercise's progress", () => {
    const legs = (startedAt: string, sets: LoggedSet[]) =>
        run('legs', startedAt, { title: 'Legs', sets });
    test.use({
        storage: seed.history([
            legs('2026-11-01T10:00', [squat(5, 100)]),
            legs('2026-11-09T10:00', [squat(10, 80), squat(12, 60, 1)]),
            legs('2026-08-01T10:00', [squat(5, 50)]),
            legs('2026-08-15T10:00', [squat(6, 55)]),
            legs('2026-09-01T10:00', [squat(7, 60)]),
            legs('2026-09-10T10:00', [squat(8, 65)]),
            legs('2026-09-20T10:00', [squat(9, 70)]),
        ]),
    });

    test(
        "REG-PRG-02 an exercise's progress, and its card on the list",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/exercises');
            const card = page.getByRole('listitem').filter({
                has: page.getByRole('link', { name: /^Back squat/ }),
            });
            await expect(card.first()).toContainText('Latest');
            await expect(card.first()).toContainText('10 @ 80, 12 @ 60 kg');
            await expect(card.first()).toContainText('Best 100 kg');

            await app.goto('/exercises/back-squat');
            await page.getByRole('tab', { name: 'Progress' }).click();
            const progress = page.getByRole('tabpanel', { name: 'Progress' });
            const best = (term: string) =>
                progress.getByRole('term').filter({ hasText: term }).locator('+ dd');
            await expect(best('Heaviest')).toContainText('100 kg for 5 reps');
            await expect(best('Most reps')).toContainText('12 reps at 60 kg');
            const chart = progress.getByRole('group', { name: 'Heaviest weight' });
            await expect(chart).toContainText('7 workouts in all time');

            // The chart by keys: from the latest, Home to the first
            await chart.focus();
            await expect
                .poll(() => app.announcements())
                .toContainEqual(expect.stringMatching(/9 Nov/));
            await page.keyboard.press('Home');
            await expect
                .poll(() => app.announcements())
                .toContainEqual(expect.stringMatching(/1 Aug/));

            await progress.getByRole('button', { name: '4 weeks' }).click();
            await expect(chart).toContainText('2 workouts');
            const table = progress.getByRole('table', {
                name: 'Heaviest weight, the last 4 weeks',
            });
            await expect(table.getByRole('row')).toHaveCount(3);

            const sessions = progress
                .getByRole('list', { name: 'Recent workouts' })
                .getByRole('link');
            await expect(sessions).toHaveCount(5);
            await progress.getByRole('button', { name: 'Show all 7' }).click();
            await expect(sessions).toHaveCount(7);
            await expect(sessions.first()).toHaveAttribute('href', /\/history\?run=/);

            await app.goto('/account/weights');
            await page.getByRole('radio', { name: 'Pounds (lb)' }).check();
            await app.goto('/exercises/back-squat?tab=progress');
            await expect(best('Heaviest')).toContainText('220.5 lb for 5 reps');
        }
    );

    test('REG-PRG-02 an exercise never done', { tag: '@p2' }, async ({ app, page }) => {
        await app.goto('/exercises/plank?tab=progress');
        await expect(
            page
                .getByRole('tabpanel', { name: 'Progress' })
                .getByText(
                    'Nothing logged yet. Do it in a workout and its bests and progress show up here.'
                )
        ).toBeVisible();
    });
});

test.describe('the suggested next workout', () => {
    const legs = workout('Legs', { steps: [reps(10, 'Back squat', { exercise: 'back-squat' })] });
    const push = workout('Push', { steps: [reps(10, 'Bench press', { exercise: 'bench-press' })] });
    test.use({
        storage: {
            ...seed.workouts([legs, push]),
            ...seed.history([
                run(legs, '2026-11-10T10:00', { sets: [squat(10, 60), squat(10, 60, 1)] }),
            ]),
        },
    });

    test(
        'REG-PRG-03 the suggested next workout on Today',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/home');
            const suggested = page.getByRole('region', { name: 'Suggested next workout' });
            await expect(suggested).toContainText('Push');
            await expect(suggested).toContainText(
                "It works your Chest, which you haven't trained in the last 7 days."
            );
            // Its title opens its details, to look at first, and back here
            await suggested.getByRole('link', { name: /^Push/ }).click();
            await expect(page).toHaveURL(/\/library\/.+\?from=home$/);
            await expect(page.getByRole('heading', { name: 'Push' }).first()).toBeVisible();
            await page.getByRole('link', { name: 'Today' }).first().click();
            await expect(page).toHaveURL('/home');
            await expect(
                page
                    .getByRole('region', { name: 'Muscles worked this week' })
                    .getByRole('link', { name: "See this week's progress" })
            ).toHaveAttribute('href', '/history?tab=muscles');
            await suggested.getByRole('button', { name: 'Start Push' }).click();
            await expect(page).toHaveURL('/workout');
            await expect(new WorkoutPage(page).title).toContainText('Push');
        }
    );
});

test.describe("the week's exercises", () => {
    const lunge = (side: 'left' | 'right', round: number): LoggedSet => ({
        round,
        step: 2,
        side,
        name: 'Dumbbell lunge',
        reps: 10,
        exerciseId: 'builtin:dumbbell-lunge',
    });
    const plank = (seconds: number): LoggedSet => ({
        round: 0,
        step: 1,
        name: 'Plank',
        seconds,
        exerciseId: 'builtin:plank',
    });
    test.use({
        storage: seed.history([
            run('legs', '2026-11-10T10:00', {
                title: 'Legs',
                sets: [
                    squat(10, 62.5),
                    squat(10, 62.5, 1),
                    plank(60),
                    lunge('left', 0),
                    lunge('right', 0),
                    lunge('left', 1),
                    lunge('right', 1),
                ],
            }),
            // 9 days ago: not this week's, but what this week beat
            run('legs', '2026-11-02T10:00', { title: 'Legs', sets: [squat(10, 60), plank(45)] }),
        ]),
    });

    test(
        "REG-PRG-04 the week's exercises, with their new bests",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/history');
            const tab = (name: string) => page.getByRole('tab', { name });
            const week = page.getByRole('region', { name: 'Exercises this week' });
            const rows = week.getByRole('listitem');
            await tab('Exercises').click();
            await expect(page).toHaveURL('/history?tab=exercises');
            await expect(rows).toHaveCount(3);
            // Added up over them: the same workout, each side's reps once
            const totals = week.getByLabel('This week in numbers');
            await expect(totals.getByRole('definition').locator('.sr-only')).toHaveText([
                '3',
                '1',
                '40',
                '1,250 kg',
            ]);
            await week.getByRole('radio', { name: 'Stretches' }).click();
            await expect(page).toHaveURL('/history?tab=exercises&kind=stretches');
            await expect(week.getByText('None in the last 7 days yet.')).toBeVisible();
            await week.getByRole('radio', { name: 'Exercises' }).click();
            await expect(page).toHaveURL('/history?tab=exercises');
            // Most sets first, then A to Z
            await expect(rows.nth(0)).toContainText('Back squat');
            await expect(rows.nth(0)).toContainText('20 reps in 2 sets, 1,250 kg lifted');
            // Each side's reps, a left and a right making a set
            await expect(rows.nth(1)).toContainText('Dumbbell lunge');
            await expect(rows.nth(1)).toContainText('20 reps each side in 2 sets');
            await expect(rows.nth(2)).toContainText('Plank');
            await expect(rows.nth(2)).toContainText('1 minute in 1 set');

            // The new bests, the first tab: a tile each, one where the heaviest is the
            // most reps, each with what it beat; a first time sets none
            await tab('Bests').click();
            const bests = page
                .getByRole('region', { name: 'New bests this week' })
                .getByRole('list', { name: 'New bests' });
            await expect(bests.getByRole('link')).toHaveText([
                /New best, heaviest and most reps: 62.5 kg for 10 reps, up from 60 kg for 10 reps, Back squat/,
                /New best, longest: 1 minute, up from 45 seconds, Plank/,
            ]);

            // A best's page comes back to the bests
            await bests.getByRole('link').last().click();
            await expect(page).toHaveURL('/exercises/plank?from=bests');
            await page.locator('.back-link', { hasText: 'Progress' }).click();
            await expect(page).toHaveURL('/history');
            await expect(bests.getByRole('link').last()).toBeFocused();

            // Its page's ‹ comes back to its row, focused
            await tab('Exercises').click();
            await rows.nth(0).getByRole('link').click();
            await expect(page).toHaveURL('/exercises/back-squat?from=progress');
            await page.locator('.back-link', { hasText: 'Progress' }).click();
            await expect(page).toHaveURL('/history?exercise=back-squat');
            await expect(rows.nth(0).getByRole('link')).toBeFocused();

            // And from the log, back to the run it was in
            await tab('Log').click();
            await page.locator('.entry__exercise', { hasText: 'Plank' }).first().click();
            await expect(page).toHaveURL(/\/exercises\/plank\?run=/);
            await page.locator('.back-link', { hasText: 'Progress' }).click();
            await expect(page).toHaveURL(/\/history\?run=/);
            await expect(tab('Log')).toHaveAttribute('aria-selected', 'true');
        }
    );
});

test.describe("Progress's tabs", () => {
    // Enough in the log and the week's exercises to scroll well down both
    const names = ['back-squat', 'bench-press', 'plank', 'push-up', 'deadlift', 'barbell-row'];
    const more = ['goblet-squat', 'overhead-press', 'walking-lunge', 'dumbbell-lunge'];
    test.use({
        reducedMotion: 'no-preference',
        storage: seed.history(
            [10, 9, 8, 7, 6].map((day) =>
                run('all', `2026-11-${String(day).padStart(2, '0')}T10:00`, {
                    title: 'All',
                    sets: [...names, ...more].map((id, step) => ({
                        round: 0,
                        step,
                        name: id,
                        reps: 10,
                        exerciseId: `builtin:${id}`,
                    })),
                })
            )
        ),
    });

    test(
        'REG-PRG-09 comes back to the place an exercise was opened from',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/history');
            await page.getByRole('tab', { name: 'Exercises' }).click();
            const week = page.getByRole('region', { name: 'Exercises this week' });
            const row = week.getByRole('link').last();
            await row.scrollIntoViewIfNeeded();
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            const down = await page.evaluate(() => window.scrollY);
            expect(down).toBeGreaterThan(50);
            const name = await row.innerText();

            await row.click();
            await expect(page).toHaveURL(/\?from=progress$/);
            await page.locator('.back-link', { hasText: 'Progress' }).click();
            await expect(page).toHaveURL(/\/history\?exercise=/);
            await expect(row).toBeFocused();
            await expect(row).toHaveText(name, { useInnerText: true });
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(down);

            // The browser's own Back comes back to the tab too, and the tab bar to the bests
            await row.click();
            await expect(page).toHaveURL(/\?from=progress$/);
            await page.goBack();
            const chosen = page.getByRole('tab', { selected: true });
            await expect(chosen).toHaveText('Exercises');
            await app.tab('Today').click();
            // Pressed before Today has loaded, Progress would be ignored (TODO.md, Known issues)
            await expect(page).toHaveURL('/home');
            await app.tab('Progress').click();
            await expect(chosen).toHaveText('Bests');
        }
    );

    test(
        'REG-PRG-09 swiped between, each starting at its top',
        { tag: '@p2' },
        async ({ app, page, isMobile }) => {
            test.skip(!isMobile, 'touch, on the phone project');
            const finger = await Finger.on(page);
            const chosen = page.getByRole('tab', { selected: true });
            const swipe = (from: number, to: number) =>
                finger.drag({ x: from, y: 450 }, { x: to, y: 450 }, { ms: 250 });
            await app.goto('/history');
            await swipe(330, 60);
            await expect(chosen).toHaveText('Time');
            await expect(page).toHaveURL('/history?tab=time');
            // Over the chart too, whose bars take a tap
            await swipe(330, 60);
            await expect(chosen).toHaveText('Muscles');

            // From far down the log, the exercises come in at their top, under the tabs
            await page.getByRole('tab', { name: 'Log' }).click();
            await expect(chosen).toHaveText('Log');
            await page.evaluate(() => window.scrollTo(0, 1200));
            await swipe(60, 330);
            await expect(chosen).toHaveText('Exercises');
            const title = page.getByRole('heading', { name: 'Exercises this week' });
            await expect(title).toBeInViewport();
            const tabs = (await page.getByRole('tablist', { name: 'Progress' }).boundingBox())!;
            const top = (await title.boundingBox())!.y - (tabs.y + tabs.height);
            expect(top).toBeGreaterThan(0);
            expect(top).toBeLessThan(60);
        }
    );
});

test.describe('a kettlebell workout', () => {
    test.use({
        storage: seed.workouts([
            workout('Kettlebell', {
                steps: [
                    reps(20, 'Kettlebell swing', { exercise: 'kettlebell-swing' }),
                    reps(10, 'Goblet squat', { exercise: 'goblet-squat' }),
                ],
            }),
        ]),
    });

    test(
        'REG-PRG-05 one kettlebell for the workout, and when to get a heavier one',
        { tag: '@p2' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Kettlebell');

            // The kettlebell's weight, said once, is on every step that uses it
            await setWheel(run.wheel('Weight, kg'), 16, 0.5);
            await run.pressDone();
            await expect(run.face).toContainText('Goblet squat');
            await expect(
                run.face.getByRole('spinbutton', { name: 'Weight, kg', exact: true })
            ).toHaveAttribute('aria-valuenow', '16');
            await run.pressDone();

            // 20 swings: time for a heavier kettlebell, not 2.5 kg more
            const notice = run.summary.getByRole('region', { name: 'Time for a new kettlebell' });
            await expect(notice).toContainText("Congratulations, you're ready to go up in weight.");
            await expect(notice).toContainText('Kettlebell swing: 20 reps @ 16 kg');
            await expect(notice).not.toContainText('Goblet squat');
            // Short of 20, a rep more
            const nextTime = run.summary.getByRole('region', { name: 'Next time' });
            await expect(nextTime).toContainText('Goblet squat: try 11 reps, up from 10');
            await expect(nextTime).not.toContainText('Kettlebell swing');
        }
    );
});

test.describe('my kettlebell, across workouts', () => {
    const swings = (weight: number) =>
        reps(15, 'Kettlebell swing', { exercise: 'kettlebell-swing', weight });
    test.use({
        storage: {
            ...seed.settings({ myEquipment: ['kettlebell'], kettlebellWeight: 16 }),
            ...seed.workouts([
                workout('Swings', { steps: [swings(16)] }),
                workout('Kettlebell', {
                    steps: [
                        swings(16),
                        reps(10, 'Goblet squat', { exercise: 'goblet-squat', weight: 16 }),
                    ],
                }),
            ]),
        },
    });

    test(
        'REG-PRG-06 a heavier kettlebell in one workout starts them all at it',
        { tag: '@p2' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Swings');
            await setWheel(run.wheel('Weight, kg'), 20, 0.5);
            await run.endWorkout();
            await run.summaryDone.click();

            // The other workout starts at it, without being changed
            await app.goto('/library');
            await run.startFromLibrary('Kettlebell');
            await expect(
                run.face.getByRole('spinbutton', { name: 'Weight, kg', exact: true })
            ).toHaveAttribute('aria-valuenow', '20');
            await run.endWorkout();
            await run.summaryDone.click();

            // And it's on Weights, to see or change
            await app.goto('/account/weights');
            await expect(
                page.getByRole('spinbutton', { name: 'My kettlebell in kilograms' })
            ).toHaveAttribute('aria-valuenow', '20');
        }
    );
});

test.describe('stretches on Today', () => {
    const push = workout('Push', { steps: [reps(10, 'Push-up', { exercise: 'push-up' })] });
    test.use({
        storage: {
            ...seed.workouts([push]),
            ...seed.history([
                run(push, '2026-11-11T07:00', { sets: sets('push-up', 'Push-up', [10], [10]) }),
            ]),
        },
    });

    test(
        "REG-PRG-07 after today's training, Today offers its stretches first",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/home');
            const card = page.getByRole('region', { name: "You've trained today" });
            await expect(card.getByRole('group', { name: /^Suggestion 1 of/ })).toContainText(
                'Stretch what you worked'
            );
            // Then the workouts to do next, swiped to
            await expect(card.getByRole('group', { name: /^Suggestion 2 of/ })).toBeAttached();
            await card.getByRole('button', { name: /^Start stretches/ }).click();
            await expect(page).toHaveURL('/workout');
            await expect(new WorkoutPage(page).face).toContainText('Doorway chest stretch');
        }
    );
});
