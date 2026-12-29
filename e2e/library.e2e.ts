import { expect, group, heading, reps, rest, run, seed, test, timed, workout } from './fixtures';
import { HistoryPage } from './history-page';
import { LibraryPage } from './library-page';
import { setWheel, WorkoutPage } from './workout-page';

// Workouts, your own and the ready-made ones on one list (library.md): REG-LIB in
// docs/regression-tests.md.

test.describe('no workouts of my own', () => {
    test(
        'REG-LIB-01 an empty library lists the ready-made workouts',
        { tag: '@p1' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            await app.goto('/library');
            await expect(app.heading('Workouts')).toBeVisible();
            await expect(page.getByRole('button', { name: 'New workout' })).toBeVisible();
            await expect(
                page.getByText('Start any of these, or make your own with New.')
            ).toBeVisible();
            // The 41 ready-made ones, A to Z, the 6 of stretches last, with no badges, as all are
            await expect(library.cards).toHaveCount(41);
            const titles = await library.titles();
            for (const part of [titles.slice(0, -6), titles.slice(-6)]) {
                expect(part).toEqual([...part].sort((a, b) => a.localeCompare(b)));
            }
            expect(titles.slice(-6).every((title) => /stretch|Mobility/.test(title))).toBe(true);
            await expect(library.card('Gym legs')).not.toContainText('Ready-made');

            await page.getByRole('button', { name: 'New workout' }).click();
            await expect(page).toHaveURL('/setup');
        }
    );
});

test.describe('my workouts', () => {
    const intervals = workout('Intervals', { steps: [timed(65), rest(20)], repeats: 3 });
    const gym = workout('Gym', {
        steps: [
            reps(10, 'Squats', { exercise: 'back-squat' }),
            reps(10, 'Bench press', { exercise: 'bench-press' }),
            reps(10, 'Rows', { exercise: 'barbell-row' }),
            rest(60),
        ],
    });
    const forever = workout('Forever', { steps: [timed(30)], repeats: 0 });
    const amrap = workout('AMRAP', {
        steps: [
            reps(10, 'Squats', { exercise: 'bodyweight-squat' }),
            reps(10, 'Push-ups', { exercise: 'push-up' }),
        ],
        timeLimitSeconds: 1200,
    });
    test.use({ storage: seed.workouts([intervals, gym, forever, amrap]) });

    test(
        'REG-LIB-02 what a card says, opening it and starting it',
        { tag: '@p1' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            await app.goto('/library');
            await expect(library.card('Intervals')).toContainText('01:05 - 00:20');
            await expect(library.card('Intervals')).toContainText('3');
            await expect(library.card('Gym')).toContainText('Squats, Bench press + 1 more');
            await expect(library.card('Forever')).toContainText('∞');
            await expect(library.card('AMRAP')).toContainText('Squats, Push-ups in 20:00');
            // Mine have no badge
            await expect(library.card('Gym')).not.toContainText('Ready-made');

            // The card opens its details; nothing starts
            const open = page.getByRole('link', { name: 'Details of Intervals' });
            await open.click();
            await expect(page).toHaveURL('/library/intervals');
            await expect(app.heading('Intervals')).toBeVisible();
            await expect(app.runBar).toBeHidden();

            // Back, with focus on the card it came from
            await app.backLink('Workouts').click();
            await expect(page).toHaveURL(/\/library/);
            await expect(open).toBeFocused();

            await page.getByRole('button', { name: 'Start Intervals' }).click();
            const run = new WorkoutPage(page);
            await expect(page).toHaveURL('/workout');
            await expect(run.title).toContainText('Intervals');
            await expect(run.pause).toBeVisible();
        }
    );
});

test.describe("a workout's details", () => {
    const legs = workout('Legs', {
        repeats: 2,
        blocks: [
            heading('Main'),
            group([reps(10, 'Back squat', { exercise: 'back-squat' })], 3, 60),
            group([timed(30)]),
        ],
    });
    test.use({
        storage: {
            ...seed.workouts([legs]),
            ...seed.history([run(legs, '2026-11-09T18:00'), run(legs, '2026-11-10T18:00')]),
        },
    });

    test("REG-LIB-03 a workout's details", { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/library/legs');
        await expect(app.heading('Legs')).toBeVisible();
        const muscles = page.getByRole('region', { name: 'Muscles it works' });
        await expect(muscles.getByRole('list', { name: 'Main' }).getByRole('listitem')).toHaveText([
            'Glutes',
            'Quads',
        ]);
        await expect(
            muscles.getByRole('list', { name: 'Supporting' }).getByRole('listitem')
        ).toHaveText(['Lower back', 'Adductors', 'Hamstrings']);

        const history = page.getByRole('region', { name: 'History' });
        await expect(history).toContainText('Done 2 times');
        const runs = history.getByRole('link');
        await expect(runs).toHaveCount(2);
        await expect(runs.first()).toHaveAccessibleName(/^Tue 10 Nov/);
        await expect(runs.last()).toHaveAccessibleName(/^Mon 9 Nov/);
        await expect(runs.first()).toHaveAttribute('href', /\/history\?run=/);

        const inIt = page.getByRole('region', { name: "What's in it" });
        await expect(inIt).toContainText('2 rounds of all of it');
        await expect(inIt.getByRole('listitem')).toContainText([
            'Main',
            /Back squat.*3 × 10, rest 1:00/,
            /Work\s+0:30/,
        ]);
        // What's in it comes first, then History, and the muscles last
        await expect(page.getByRole('main').getByRole('region').first()).toHaveAccessibleName(
            "What's in it"
        );
        await expect(page.getByRole('main').getByRole('region').last()).toHaveAccessibleName(
            'Muscles it works'
        );

        await inIt.getByRole('link', { name: 'Back squat' }).click();
        await expect(page).toHaveURL('/library/legs/back-squat');
        await expect(app.heading('Back squat')).toBeVisible();
        await expect(app.tab('Workouts')).toHaveAttribute('aria-current', 'true');
        await app.backLink('Legs').click();
        await expect(page).toHaveURL('/library/legs');

        await page.getByRole('button', { name: 'Edit' }).click();
        await expect(page).toHaveURL(/\/setup/);
        await expect(page.getByRole('textbox', { name: /title/i })).toHaveValue('Legs');

        await app.goto('/library/not-a-workout');
        await expect(page.getByText('Workout not found')).toBeVisible();
    });
});

test.describe('deleting', () => {
    const legsDay = workout('Legs day', { steps: [timed(30)] });
    const arms = workout('Arms', { steps: [timed(30)] });
    test.use({
        storage: {
            ...seed.workouts([legsDay, arms]),
            ...seed.history([run(legsDay, '2026-11-09T18:00'), run(legsDay, '2026-11-10T18:00')]),
        },
    });

    test('REG-LIB-04 delete from the menu, and Undo', { tag: '@p1' }, async ({ app, page }) => {
        const library = new LibraryPage(page);
        await app.goto('/library');
        await (await library.options('Legs day')).getByRole('button', { name: 'Delete' }).click();
        await expect(library.card('Legs day')).toHaveCount(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(app.undoBar).toContainText('Deleted "Legs day"');
        await expect(app.undo).toBeFocused();

        // No timer on it
        await page.clock.fastForward('02:00');
        await expect(app.undoBar).toBeVisible();

        await app.undo.click();
        await expect(library.card('Legs day')).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'Open options for Legs day' })).toBeFocused();

        // Escape closes the bar without undoing
        await (await library.options('Legs day')).getByRole('button', { name: 'Delete' }).click();
        await expect(app.undo).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(app.undoBar).toBeHidden();
        await expect(library.card('Legs day')).toHaveCount(0);

        // Another page takes the bar away; the history keeps the deleted workout's runs
        await (await library.options('Arms')).getByRole('button', { name: 'Delete' }).click();
        await app.tab('Progress').click();
        await expect(app.undoBar).toBeHidden();
        await page.getByRole('tab', { name: 'Log' }).click();
        await expect(new HistoryPage(page).entry('Legs day')).toHaveCount(2);
    });
});

test.describe('the order', () => {
    test.use({
        storage: seed.workouts(
            ['Zone 2', 'arms', 'Bench'].map((title) => workout(title, { steps: [timed(30)] }))
        ),
    });

    test(
        'REG-LIB-05 the list is A to Z, with nothing to move',
        { tag: '@p2' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            await app.goto('/library');
            const filters = await library.openFilters();
            await filters.getByRole('button', { name: 'My own' }).click();
            await filters.getByRole('button', { name: 'Show 3 workouts' }).click();
            await expect(filters).toBeHidden();
            // Polled, as the list can still be filtering just after the choice
            await expect.poll(() => library.titles()).toEqual(['arms', 'Bench', 'Zone 2']);
            const options = await library.options('Bench');
            await expect(options.getByRole('button')).toHaveCount(4);
            await expect(options.getByRole('button', { name: /^Move/ })).toHaveCount(0);
        }
    );
});

test.describe('the plan page suggests a workout', () => {
    const squats = workout('Squat day', {
        steps: [reps(10, 'Back squat', { exercise: 'back-squat' })],
    });
    const bench = workout('Bench day', {
        steps: [reps(10, 'Bench press', { exercise: 'bench-press' })],
    });
    test.use({
        storage: {
            ...seed.workouts([squats, bench]),
            ...seed.plan({ mon: ['squat-day'], thu: ['bench-day'] }),
        },
    });

    test(
        'REG-LIB-06 missing muscle groups and the workout to fill them',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/plan');
            const missing = page.getByRole('region', { name: 'Missing muscle groups' });
            await expect(missing.getByRole('list').first().getByRole('link')).toHaveText([
                'Biceps',
                'Forearms',
                'Abs',
                'Obliques',
                'Traps',
                'Upper back',
                'Abductors',
                'Calves',
            ]);
            const works = page.getByRole('region', { name: 'What your plan works' });
            await expect(
                works.getByRole('list', { name: 'Supporting' }).getByRole('link')
            ).toHaveText(['Shoulders', 'Triceps', 'Lower back', 'Adductors', 'Hamstrings']);
            await expect(missing).toContainText('Band full body');
            await expect(missing).toContainText('Adds Shoulders, Biceps, Triceps and 7 more.');

            await missing.getByRole('link', { name: 'Calves' }).click();
            await expect(page).toHaveURL(/\/exercises\?muscles=calves(&|$)/);
            await expect(page.getByRole('button', { name: 'Remove filter: Calves' })).toBeVisible();
        }
    );

    test(
        'REG-LIB-09 Add to a day: the suggestion on several days at once, with Undo',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/plan');
            const missing = page.getByRole('region', { name: 'Missing muscle groups' });
            const add = missing.getByRole('button', { name: 'Plan Band full body on a day' });
            await add.click();
            const dialog = page.getByRole('dialog', { name: 'Plan Band full body on…' });
            await expect(dialog).toBeVisible();
            // Each day says what's on it already, and the muscles those work
            await expect(dialog.getByRole('button', { name: /^Monday/ })).toContainText(
                'Squat day: Glutes, Quads'
            );
            const tuesday = dialog.getByRole('button', { name: /^Tuesday/ });
            const saturday = dialog.getByRole('button', { name: /^Saturday/ });
            await tuesday.click();
            await saturday.click();
            await expect(tuesday).toHaveAttribute('aria-pressed', 'true');
            await expect(saturday).toHaveAttribute('aria-pressed', 'true');
            await dialog.getByRole('button', { name: 'Done' }).click();
            await expect(dialog).toBeHidden();

            await expect(app.undoBar).toContainText(
                'Band full body planned on Tuesday and Saturday'
            );
            for (const name of ['Tuesday', 'Saturday']) {
                await page.getByRole('tab', { name: new RegExp(`^${name}`) }).click();
                await expect(
                    page.getByRole('region', { name, exact: true }).getByRole('listitem')
                ).toContainText(['Band full body']);
            }
            // Planned now, so another is suggested for what's left
            await expect(missing).not.toContainText('Band full body');
            const plan = await app.stored<{ days: string[][] }>('week-plan');
            expect(plan?.days[1]).toEqual(['builtin:band-full-body']);
            expect(plan?.days[5]).toEqual(['builtin:band-full-body']);

            await app.undo.click();
            await expect(missing).toContainText('Band full body');
            // Back on Add to a day
            await expect(add).toBeFocused();
            await page.getByRole('tab', { name: /^Tuesday/ }).click();
            await expect(page.getByRole('region', { name: 'Tuesday', exact: true })).toContainText(
                'Nothing planned'
            );
            const undone = await app.stored<{ days: string[][] }>('week-plan');
            expect(undone?.days.flat()).toEqual(['squat-day', 'bench-day']);
        }
    );
});

test.describe('ready-made workouts', () => {
    test.use({ storage: seed.workouts([workout('Legs', { steps: [timed(30)] })]) });

    test(
        'REG-LIB-07 ready-made workouts: filter, look, copy, start as they are',
        { tag: '@p1' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            await app.goto('/library');
            await expect(library.card('Legs')).toHaveCount(1);
            await expect(library.cards).toHaveCount(1 + 41);

            // Only what I have, with a kettlebell: those needing nothing or a kettlebell
            const filters = await library.openFilters();
            await filters.getByRole('switch', { name: 'Only what I have' }).click();
            await filters.getByRole('button', { name: /^My equipment/ }).click();
            await filters.getByRole('button', { name: 'Kettlebell', exact: true }).click();
            await page.keyboard.press('Escape');
            await expect(filters).toBeHidden();
            await expect(page.getByRole('button', { name: 'Filters 1 on' })).toBeFocused();
            await expect(library.card('Kettlebell AMRAP')).toHaveCount(1);
            await expect(library.card('Tabata')).toHaveCount(1);
            await expect(library.card('Gym legs')).toHaveCount(0);
            await page.getByRole('button', { name: 'Remove filter: What I have' }).click();

            await page.getByRole('link', { name: 'Details of Gym legs' }).click();
            await expect(page).toHaveURL('/library/builtin:gym-legs');
            await expect(page.getByRole('main')).toContainText('Ready-made');
            await expect(page.getByRole('region', { name: "What's in it" })).toContainText(
                /Back squat.*12, 10, 8.*rest 2:30/
            );
            await expect(page.getByRole('region', { name: 'Muscles it works' })).toBeVisible();
            await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);

            await page.getByRole('button', { name: 'Make a copy' }).click();
            await expect(page).toHaveURL(/\/setup/);
            await expect(page.getByRole('textbox', { name: /title/i })).toHaveValue(
                'Gym legs (copy)'
            );
            const saved = await app.stored<{ title: string }[]>('workouts');
            expect(saved?.map((w) => w.title)).toContain('Gym legs (copy)');

            // Started as it is, with no copy made
            await app.goto('/library');
            await page.getByRole('button', { name: 'Start Tabata' }).click();
            await expect(page).toHaveURL('/workout');
            const after = await app.stored<{ title: string }[]>('workouts');
            expect(after?.map((w) => w.title)).not.toContain('Tabata');

            // The old addresses
            await app.goto('/ready-made/gym-legs');
            await expect(page).toHaveURL('/library/builtin:gym-legs');
            await app.goto('/ready-made');
            await expect(page).toHaveURL('/library');
            await app.goto('/library/builtin:nope');
            await expect(page.getByText('Workout not found')).toBeVisible();
        }
    );
});

test.describe("swapping an exercise on a workout's page", () => {
    test(
        'REG-LIB-14 on a ready-made one, kept through a reload, and put back',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/library/builtin:gym-legs');
            const steps = page.getByRole('region', { name: "What's in it" });
            await steps.getByRole('button', { name: 'Swap Back squat' }).click();
            const dialog = page.getByRole('dialog', { name: 'Swap Back squat' });
            await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(dialog).toBeHidden();
            const swap = page.locator('#outline-swap-0');
            await expect(swap).toBeFocused();

            await swap.click();
            await dialog.getByRole('button', { name: 'Barbell', exact: true }).click();
            const best = dialog.getByRole('button', { name: /^Best match/ });
            await expect(best).toContainText('Barbell');
            await dialog.getByRole('button', { name: 'Any', exact: true }).click();
            await best.click();

            await expect(dialog).toBeHidden();
            await expect(steps).toContainText('Swapped from Back squat');
            await expect(app.undoBar).toContainText('Swapped to');
            await expect(swap).toBeFocused();
            expect(await app.stored('workouts')).toBeNull();

            await app.reload();
            await expect(steps).toContainText('Swapped from Back squat');
            await expect(steps.getByRole('button', { name: /^Change / }).first()).toContainText(
                '12, 10, 8'
            );
            await swap.click();
            await page.getByRole('button', { name: 'Put back Back squat' }).click();
            await expect(steps.getByRole('button', { name: 'Swap Back squat' })).toBeFocused();
            await expect(steps).not.toContainText('Swapped from');
            await expect.poll(() => app.stored('ready-made-changes')).toEqual([]);
        }
    );

    test.describe('on your own', () => {
        const legs = workout('Legs', {
            steps: [reps(10, 'Back squat', { exercise: 'back-squat', weight: 60 })],
        });
        test.use({ storage: seed.workouts([legs]) });

        test('REG-LIB-14 changes the workout, with Undo', { tag: '@p2' }, async ({ app, page }) => {
            await app.goto(`/library/${legs.id}`);
            await page.getByRole('button', { name: 'Swap Back squat' }).click();
            const dialog = page.getByRole('dialog', { name: 'Swap Back squat' });
            await dialog.getByRole('searchbox', { name: 'Search exercises' }).fill('goblet');
            await dialog.getByRole('button', { name: /^Goblet squat/ }).click();

            await expect(app.undoBar).toContainText('Swapped to Goblet squat');
            await expect
                .poll(async () => JSON.stringify(await app.stored('workouts')))
                .toContain('Goblet squat');
            await app.undoBar.getByRole('button', { name: 'Undo' }).click();
            await expect(page.getByRole('button', { name: 'Swap Back squat' })).toBeFocused();
            await expect
                .poll(async () => JSON.stringify(await app.stored('workouts')))
                .not.toContain('Goblet squat');
        });
    });
});

test.describe("a ready-made workout's reps and weights", () => {
    test(
        'REG-LIB-10 set them on its Details before running it',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/library/builtin:gym-legs');
            const amounts = page.getByRole('region', { name: "What's in it" });
            const squat = amounts.getByRole('button', { name: /^Change Back squat/ });
            await expect(squat).toHaveAccessibleName('Change Back squat, 12, 10, 8');

            await squat.click();
            const dialog = page.getByRole('dialog', { name: 'Back squat' });
            for (const set of [1, 2, 3]) {
                await setWheel(
                    dialog.getByRole('spinbutton', { name: `Back squat Set ${set} Weight (kg)` }),
                    60,
                    0.5
                );
            }
            await dialog.getByRole('button', { name: 'Save' }).click();
            await expect(dialog).toBeHidden();
            await expect(squat).toHaveAccessibleName('Change Back squat, 12, 10, 8 @ 60 kg');
            await expect(app.undoBar).toContainText('Back squat: 12, 10, 8 @ 60 kg');
            await expect(page.getByText('With your own reps and weights.')).toBeVisible();

            // The workout starts with them, as it is: no copy made
            await page.getByRole('button', { name: 'Start Gym legs' }).click();
            const run = new WorkoutPage(page);
            await expect(page).toHaveURL('/workout');
            await expect(run.wheel('Weight, kg')).toHaveAttribute('aria-valuenow', '60');
            expect(await app.stored('workouts')).toBeNull();
        }
    );

    test(
        "REG-LIB-10 a timed exercise's time, kept through a reload",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/library/builtin:core-in-15');
            const amounts = page.getByRole('region', { name: "What's in it" });
            const plank = amounts.getByRole('button', { name: /^Change Plank/ });
            await expect(plank).toHaveAccessibleName('Change Plank, 3 × 0:45');

            await plank.click();
            const dialog = page.getByRole('dialog', { name: 'Plank' });
            for (const round of [1, 2, 3]) {
                await setWheel(
                    dialog.getByRole('spinbutton', { name: `Plank Round ${round} Seconds` }),
                    30
                );
            }
            await dialog.getByRole('button', { name: 'Save' }).click();
            await expect(plank).toHaveAccessibleName('Change Plank, 3 × 0:30');

            await app.reload();
            await expect(plank).toHaveAccessibleName('Change Plank, 3 × 0:30');
            const saved =
                await app.stored<{ steps: { seconds?: number }[] }[]>('ready-made-changes');
            expect(saved?.[0].steps).toEqual([
                { step: 4, exerciseId: 'builtin:plank', seconds: 30 },
            ]);
        }
    );
});

test.describe('deleting the workout that is running', () => {
    test.use({
        storage: seed.workouts([workout('Legs', { steps: [timed(30), rest(10)], repeats: 3 })]),
    });

    test(
        "REG-LIB-08 deleting the workout that's running",
        { tag: '@p3' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Legs');
            await run.close.click();
            await (await library.options('Legs')).getByRole('button', { name: 'Delete' }).click();
            // Today's behaviour (an open question in library.md): it carries on in the bar...
            await expect(app.runBar).toContainText('Legs');
            // ...until a reload, after which it's gone
            await app.reload();
            await expect(app.runBar).toBeHidden();
        }
    );
});

test.describe('favourites saved by an older version', () => {
    const legs = workout('Legs', { steps: [timed(30)] });
    test.use({
        storage: {
            // Data version 5, when your workouts' hearts were on the workouts themselves
            'data-version': '5',
            workouts: JSON.stringify([
                { ...legs, favourite: true },
                workout('Arms', { steps: [timed(45)] }),
            ]),
            'ready-made-favourites': JSON.stringify([{ id: 'builtin:gym-legs', updatedAt: 1 }]),
        },
    });

    test(
        'REG-LIB-11 hearts on your workouts become favourites of their own',
        { tag: '@p1' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            await app.goto('/library');
            const filters = await library.openFilters();
            await filters.getByRole('button', { name: 'Favourites' }).click();
            await filters.getByRole('button', { name: 'Show 2 workouts' }).click();
            await expect(filters).toBeHidden();

            await expect.poll(() => library.titles()).toEqual(['Gym legs', 'Legs']);
            await expect(page.getByRole('button', { name: 'Favourite Legs' })).toHaveAttribute(
                'aria-pressed',
                'true'
            );
            expect(await app.stored('favourites')).toEqual([
                { id: 'builtin:gym-legs', updatedAt: 1 },
                { id: legs.id, updatedAt: legs.updatedAt },
            ]);
            const saved = await app.stored<Record<string, unknown>[]>('workouts');
            expect(saved?.map((w) => 'favourite' in w)).toEqual([false, false]);
            expect(await app.stored('ready-made-favourites')).toBeNull();
        }
    );
});

test.describe('stretches', () => {
    test.use({ storage: seed.workouts([workout('Legs', { steps: [timed(30)] })]) });

    test(
        'REG-LIB-12 only stretches, or none, kept through a reload',
        { tag: '@p2' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            const section = page.getByRole('heading', { level: 3, name: 'Stretches' });
            const stretches = [
                'Full-body stretch',
                'Lower-body stretch',
                'Mobility flow',
                'Post-run stretch',
                'Pre-run stretch',
                'Upper-body stretch',
            ];
            await app.goto('/library');
            await expect(section).toBeVisible();
            await expect.poll(async () => (await library.titles()).slice(-6)).toEqual(stretches);

            let filters = await library.openFilters();
            await filters.getByRole('radio', { name: 'Stretches' }).check();
            await expect.poll(() => library.titles()).toEqual(stretches);
            await expect(section).toHaveCount(0);

            await filters.getByRole('radio', { name: 'Training' }).check();
            await expect(library.cards).toHaveCount(1 + 41 - 6);
            await expect(library.card('Mobility flow')).toHaveCount(0);
            await expect(page.getByText('36 of 42 workouts')).toBeVisible();

            await app.reload();
            await expect(
                page.getByRole('button', { name: 'Remove filter: Training' })
            ).toBeVisible();
            await expect(library.cards).toHaveCount(36);

            await page.getByRole('button', { name: 'Clear all' }).click();
            filters = await library.openFilters();
            await expect(filters.getByRole('radio', { name: 'All', exact: true })).toBeChecked();
            await expect(library.cards).toHaveCount(42);
        }
    );
});

test.describe('where, how long, and push or pull', () => {
    test.use({
        storage: seed.workouts([
            workout('Garage push', {
                steps: [
                    reps(10, 'Push-ups', { exercise: 'push-up' }),
                    reps(10, 'Dips', { exercise: 'dip' }),
                ],
            }),
            workout('Forever', { steps: [timed(30)], repeats: 0 }),
        ]),
    });

    test(
        'REG-LIB-13 at home or a gym, by length, and push or pull',
        { tag: '@p2' },
        async ({ app, page }) => {
            const library = new LibraryPage(page);
            await app.goto('/library');
            await expect(library.cards).toHaveCount(43);

            const filters = await library.openFilters();
            const chip = (name: string) => filters.getByRole('button', { name, exact: true });
            await chip('Gym').click();
            await expect(library.cards).toHaveCount(6);
            await expect(library.card('Gym legs')).toHaveCount(1);
            await chip('At home').click();
            await expect(chip('Gym')).toHaveAttribute('aria-pressed', 'false');
            await expect(library.cards).toHaveCount(37);
            await expect(library.card('Forever')).toHaveCount(1);

            // As its card says; one that runs until stopped has no length
            await chip('31–45 min').click();
            await expect(library.card('Dumbbell upper')).toContainText('About 32 min');
            await expect(library.card('Forever')).toHaveCount(0);
            await expect(library.card('Tabata')).toHaveCount(0);

            await chip('Up to 15 min').click();
            await chip('Push').click();
            await expect.poll(() => library.titles()).toEqual(['Garage push']);
            // The two together have the upper-body days that are neither alone
            await chip('Pull').click();
            await expect(library.card('Dumbbell upper')).toHaveCount(1);

            await page.keyboard.press('Escape');
            await expect(page.getByRole('button', { name: 'Filters 5 on' })).toBeFocused();

            // Kept through a workout's details and back
            await page.getByRole('link', { name: 'Details of Garage push' }).click();
            await app.backLink('Workouts').click();
            await page.getByRole('button', { name: 'Remove filter: Pull' }).click();
            await expect.poll(() => library.titles()).toEqual(['Garage push']);
            await page.getByRole('searchbox', { name: 'Search' }).fill('squat');
            await expect(library.cards).toHaveCount(0);

            await page.getByRole('button', { name: 'Clear all' }).click();
            await expect(library.cards).toHaveCount(43);
        }
    );
});
