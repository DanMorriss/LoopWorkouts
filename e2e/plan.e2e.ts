import { expect, reps, run, seed, test, workout } from './fixtures';
import { CreatePage } from './create-page';
import { LibraryPage } from './library-page';
import { WorkoutPage } from './workout-page';

// Today and the weekly plan (planning.md): REG-PLAN in docs/regression-tests.md. The clock is at
// NOW, Wednesday 11 November 2026 at 09:00.

const legs = workout('Legs', { steps: [reps(10, 'Back squat', { exercise: 'back-squat' })] });
const push = workout('Push', { steps: [reps(10, 'Bench press', { exercise: 'bench-press' })] });
const pull = workout('Pull', { steps: [reps(10, 'Barbell row', { exercise: 'barbell-row' })] });

type Page = import('@playwright/test').Page;

/** A day's tab in the Plan page's week, by its name ("Thursday"). */
const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });

/** A day under the Plan page's week, open or not, by its name ("Wednesday · today" for today). */
const day = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** Shows a day under the Plan page's week, as a tap on its tab does, and gives it. */
async function show(page: Page, name: string) {
    await tab(page, name.split(' ')[0]).click();
    return day(page, name);
}

test.describe('a new guest', () => {
    test(
        'REG-PLAN-01 Get started: use a ready-made week, then Undo',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/home');
            const getStarted = page.getByRole('region', { name: 'Get started' });
            await expect(page.getByRole('region', { name: 'This week' })).toHaveCount(0);
            await expect(getStarted.getByRole('article')).toHaveAccessibleName(
                'No equipment, 3 days'
            );
            await expect(
                getStarted.getByRole('link', { name: 'Bodyweight basics : Mon' })
            ).toBeVisible();
            // Three days of training, and two of active rest, which are optional
            await expect(getStarted.getByRole('article')).toContainText('3 days a week');
            await expect(getStarted.getByRole('article')).toContainText(
                'Plus 2 days of active rest'
            );
            await expect(getStarted.getByRole('link', { name: 'All plans' })).toBeVisible();
            await expect(
                getStarted.getByRole('link', { name: 'Make your own plan' })
            ).toBeVisible();
            // Or a workout to try first: the plan's for today, a Wednesday
            await expect(getStarted).toContainText('Not ready for a week? Try one first:');
            await expect(
                getStarted.getByRole('button', { name: 'Start Cardio intervals' })
            ).toBeVisible();

            await getStarted.getByRole('button', { name: 'Use No equipment, 3 days' }).click();
            const week = page.getByRole('region', { name: 'This week' });
            await expect(week).toBeVisible();
            await expect(getStarted).toHaveCount(0);
            // Planned today, a Wednesday, so Monday's counts from next week (PLN-3)
            await expect(week.getByRole('tab')).toContainText([
                'Monday: Bodyweight basics, from next week',
                'Tuesday: Mobility flow, active rest, from next week',
                'Wednesday, today: Cardio intervals, due today',
                'Thursday: nothing planned',
                'Friday: Core in 15, to come; Tabata, to come',
                'Saturday: Full-body stretch, active rest, to come',
                'Sunday: nothing planned',
            ]);
            // Today's picked, with its workout to start
            await expect(week.getByRole('tab', { selected: true })).toContainText(
                'Wednesday, today'
            );
            await expect(
                week.getByRole('button', { name: 'Start Cardio intervals' })
            ).toBeVisible();
            await expect(app.undoBar).toContainText('Your week is planned: No equipment, 3 days');
            // The ready-made workouts are planned as they are, not copied into my own
            expect(await app.stored('workouts')).toBeNull();

            await app.undo.click();
            await expect(getStarted).toBeVisible();
            await expect(week).toHaveCount(0);
            const plan = await app.stored<{ days: string[][] }>('week-plan');
            expect(plan?.days.flat()).toEqual([]);
        }
    );
});

test.describe('a new guest, focus', () => {
    test(
        'REG-PLAN-01 focus moves to Edit plan once a plan is used',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/home');
            await page.getByRole('button', { name: 'Use No equipment, 3 days' }).click();
            await expect(page.getByRole('link', { name: 'Edit plan' })).toBeFocused();
        }
    );
});

test.describe('planning by hand', () => {
    test.use({ storage: seed.workouts([legs, push]) });

    test('REG-PLAN-02 plan the week by hand', { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/home');
        const week = page.getByRole('region', { name: 'This week' });
        await expect(week).toContainText('Nothing planned yet.');
        await expect(week.getByRole('button', { name: /^Use / })).toBeVisible();
        await expect(week.getByRole('link', { name: 'All plans' })).toBeVisible();

        await week.getByRole('link', { name: 'Make your own plan' }).click();
        await expect(page).toHaveURL('/plan');
        await expect(app.heading('Plan')).toBeVisible();
        await expect(app.backLink('Today')).toBeVisible();
        await expect(app.tab('Today')).toHaveAttribute('aria-current', 'true');
        // With nothing planned, a ready-made week first, then each day to fill: not yet planned,
        // rather than a rest day
        await expect(
            page.getByRole('region', { name: 'Start with a ready-made week' })
        ).toBeVisible();
        for (const name of ['Monday', 'Tuesday', 'Thursday', 'Sunday']) {
            await expect(await show(page, name)).toContainText('Nothing planned yet.');
        }

        const thursday = await show(page, 'Thursday');
        const add = thursday.getByRole('button', { name: 'Add a workout to Thursday' });
        await add.click();
        const dialog = page.getByRole('dialog', { name: 'Plan on Thursday' });
        await expect(dialog).toBeVisible();
        // After its ‹ Back, Make a new workout comes first
        await expect(dialog.getByRole('listitem').first().getByRole('button')).toHaveAccessibleName(
            'Make a new workout'
        );
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(add).toBeFocused();

        await add.click();
        await dialog.getByRole('button', { name: /^Push/ }).click();
        await expect(thursday.getByRole('listitem')).toHaveCount(1);
        await expect(thursday.getByRole('listitem')).toContainText('Push');
        await expect(add).toBeFocused();
        await expect.poll(() => app.announcements()).toContain('Push planned on Thursday');

        await add.click();
        await expect(dialog.getByRole('button', { name: /^Push/ })).toBeDisabled();
        await expect(dialog.getByRole('button', { name: /^Push/ })).toContainText('Planned');
        await dialog.getByRole('button', { name: 'Back', exact: true }).click();
        await thursday.getByRole('button', { name: 'Take Push off Thursday' }).click();
        await expect(thursday).toContainText('Nothing planned');
        // With Undo, which takes focus; closed, focus goes to the day's Add
        await expect(app.undoBar).toContainText('Push taken off Thursday');
        await page.keyboard.press('Escape');
        await expect(add).toBeFocused();

        await add.click();
        await dialog.getByRole('button', { name: /Make a new workout/ }).click();
        await expect(page).toHaveURL('/setup?planOn=3&from=%2Fplan');
        await expect(app.backLink('Plan')).toBeVisible();
        const plan = await app.stored<{ days: string[][] }>('week-plan');
        expect(plan?.days.flat() ?? []).toEqual([]);
    });

    test(
        'REG-PLAN-07 make a new workout for a day, and come back to the plan with it',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/plan');
            const thursday = await show(page, 'Thursday');
            await thursday.getByRole('button', { name: 'Add a workout to Thursday' }).click();
            await page
                .getByRole('dialog', { name: 'Plan on Thursday' })
                .getByRole('button', { name: /Make a new workout/ })
                .click();
            const create = new CreatePage(page);
            await create.build('Sprints', [{ kind: 'Timed', seconds: 30 }]);
            await create.save.click();

            await expect(page).toHaveURL(/\/plan\?saved=/);
            await expect(thursday.getByRole('listitem')).toContainText(['Sprints']);
            await expect(
                thursday.getByRole('button', { name: 'Add a workout to Thursday' })
            ).toBeFocused();
            await expect
                .poll(() => app.announcements())
                .toContain('Saved Sprints, planned on Thursday');
        }
    );

    test(
        'REG-PLAN-08 Add to plan from a workout: several days at once, with Undo',
        { tag: '@p1' },
        async ({ app, page }) => {
            await app.goto('/library');
            const options = await new LibraryPage(page).options('Legs');
            await options.getByRole('button', { name: 'Add to plan' }).click();
            const dialog = page.getByRole('dialog', { name: 'Plan Legs on…' });
            await expect(dialog).toBeVisible();
            const monday = dialog.getByRole('button', { name: /^Monday/ });
            await monday.click();
            await expect(monday).toHaveAttribute('aria-pressed', 'true');
            await dialog.getByRole('button', { name: /^Thursday/ }).click();
            await dialog.getByRole('button', { name: 'Done' }).click();
            await expect(dialog).toBeHidden();
            await expect(app.undoBar).toContainText('Legs planned on Monday and Thursday');

            // Its Details say where it's planned; Change days takes it off one
            await page.getByRole('link', { name: 'Details of Legs', exact: true }).click();
            await expect(page.getByText('On your plan: Mon, Thu')).toBeVisible();
            await page.getByRole('button', { name: 'Change days' }).click();
            await dialog.getByRole('button', { name: /^Monday/ }).click();
            await dialog.getByRole('button', { name: 'Done' }).click();
            await expect(page.getByText('On your plan: Thu')).toBeVisible();
            await expect(app.undoBar).toContainText('Legs taken off Monday');

            await app.undo.click();
            await expect(page.getByText('On your plan: Mon, Thu')).toBeVisible();
            await expect(page.getByRole('button', { name: 'Change days' })).toBeFocused();
            const plan = await app.stored<{ days: string[][] }>('week-plan');
            expect(plan?.days).toEqual([['legs'], [], [], ['legs'], [], [], []]);
        }
    );
});

test.describe("today's workouts, under the week", () => {
    const legsToday = run(legs, '2026-11-11T08:00');
    const pushToday = run(push, '2026-11-11T08:20');
    test.use({
        storage: { ...seed.workouts([legs, push]), ...seed.plan({ wed: ['push', 'legs'] }) },
    });

    test('REG-PLAN-03 due today', { tag: '@p1' }, async ({ app, page }) => {
        await app.goto('/home');
        const due = page.getByRole('tabpanel', { name: 'Wednesday 11 Today' });
        const starts = due.getByRole('button', { name: /^Start / });
        await expect(starts).toHaveCount(2);
        await expect(starts.first()).toHaveAccessibleName('Start Push');
        await expect(starts.last()).toHaveAccessibleName('Start Legs');
        await expect(page.getByRole('region', { name: /suggested|Fancy a workout/i })).toHaveCount(
            0
        );

        await due.getByRole('button', { name: 'Start Push' }).click();
        const run = new WorkoutPage(page);
        await expect(page).toHaveURL('/workout');
        await expect(run.title).toContainText('Push');
    });

    test.describe('with Legs done today', () => {
        test.use({
            storage: {
                ...seed.workouts([legs, push]),
                ...seed.plan({ wed: ['push', 'legs'] }),
                ...seed.history([legsToday]),
            },
        });

        test(
            'REG-PLAN-03 only what is still due is listed',
            { tag: '@p1' },
            async ({ app, page }) => {
                await app.goto('/home');
                const due = page.getByRole('tabpanel', { name: 'Wednesday 11 Today' });
                await expect(due.getByRole('button', { name: /^Start / })).toHaveAccessibleName(
                    'Start Push'
                );
                await expect(due.getByRole('link', { name: /^Legs/ })).toContainText('Done');
            }
        );
    });

    test.describe('with both done today', () => {
        test.use({
            storage: {
                ...seed.workouts([legs, push]),
                ...seed.plan({ wed: ['push', 'legs'] }),
                ...seed.history([legsToday, pushToday]),
            },
        });

        test(
            'REG-PLAN-03 all done, and still no suggestion (M4)',
            { tag: '@p1' },
            async ({ app, page }) => {
                await app.goto('/home');
                const due = page.getByRole('tabpanel', { name: 'Wednesday 11 Today' });
                await expect(due.getByRole('link', { name: /Done$/ })).toHaveCount(2);
                await expect(due.getByRole('button', { name: /^Start / })).toHaveCount(0);
                await expect(
                    page.getByRole('region', { name: 'Suggested next workout' })
                ).toHaveCount(0);
            }
        );
    });
});

test.describe('how the week is going', () => {
    test.use({
        storage: {
            ...seed.workouts([legs, push, pull]),
            ...seed.plan({ mon: ['legs'], tue: ['push'], wed: ['legs'], fri: ['pull'] }),
            ...seed.history([run(legs, '2026-11-09T18:00')]),
        },
    });

    test(
        'REG-PLAN-04 how this week is going, on Today and the Plan page',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/home');
            const week = page.getByRole('region', { name: 'This week' });
            await expect(week.getByRole('tab')).toContainText([
                'Monday: Legs, done',
                'Tuesday: Push, missed',
                'Wednesday, today: Legs, due today',
                'Thursday: nothing planned',
                'Friday: Pull',
            ]);
            await expect(week).toContainText('1 of 4 done this week · Next: Pull on Friday');

            await week.getByRole('link', { name: 'Edit plan' }).click();
            // The same week, said the same way
            await expect(tab(page, 'Monday')).toHaveAccessibleName('Monday: Legs, done');
            await expect(await show(page, 'Monday')).toContainText('Done');
            await expect(await show(page, 'Tuesday')).toContainText('Missed');
            await expect(await show(page, 'Wednesday · today')).toContainText('Due');
            const tally = page.getByText('1 of 4 done this week · Next: Pull on Friday');
            await expect(tally).toBeVisible();

            // Planned on a day already gone this week, it counts from next week
            await (await show(page, 'Monday'))
                .getByRole('button', { name: 'Add a workout to Monday' })
                .click();
            await page
                .getByRole('dialog', { name: 'Plan on Monday' })
                .getByRole('button', { name: /^Push/ })
                .click();
            await expect(
                day(page, 'Monday').getByRole('listitem').filter({ hasText: 'Push' })
            ).toContainText('From next week');
            await expect(tally).toBeVisible();
        }
    );

    test(
        "REG-PLAN-11 a day picked on Today's week shows what's on it, and opens its workout",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/home');
            const week = page.getByRole('region', { name: 'This week' });
            await expect(week.getByRole('tab', { selected: true })).toHaveAccessibleName(
                'Wednesday, today: Legs, due today'
            );

            const tuesday = week.getByRole('tab', { name: /^Tuesday/ });
            await tuesday.click();
            await expect(tuesday).toHaveAttribute('aria-selected', 'true');
            const panel = week.getByRole('tabpanel', { name: 'Tuesday 10' });
            await expect(panel.getByRole('link', { name: /^Push/ })).toContainText('Missed');
            await expect(panel.getByRole('button', { name: /^Start / })).toHaveCount(0);

            // The arrow keys move through the days
            await page.keyboard.press('ArrowRight');
            await expect(week.getByRole('tab', { name: /^Wednesday/ })).toBeFocused();
            await expect(week.getByRole('tabpanel', { name: 'Wednesday 11 Today' })).toBeVisible();
            await page.keyboard.press('ArrowLeft');

            await panel.getByRole('link', { name: /^Push/ }).click();
            await expect(page).toHaveURL(/\/library\/.+\?from=home$/);
            await app.backLink('Today').click();
            await expect(page).toHaveURL('/home');
        }
    );
});

test.describe('the ready-made plans', () => {
    test.use({
        storage: { ...seed.workouts([legs]), ...seed.settings({ trainingGoal: 'fitness' }) },
    });

    test(
        "REG-PLAN-05 the ready-made plans page, and a plan's workouts",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/home');
            await page.getByRole('link', { name: 'All plans' }).click();
            await expect(page).toHaveURL('/ready-made-plans');
            await expect(app.backLink('Today')).toBeVisible();
            await expect(app.tab('Today')).toHaveAttribute('aria-current', 'true');
            const plans = page.getByRole('main').getByRole('article');
            await expect(plans.first()).toHaveAccessibleName('Fitness, 4 days');
            await expect(plans.nth(1)).toHaveAccessibleName('Kettlebell, 3 days');
            await expect(plans.nth(2)).toHaveAccessibleName('Kettlebell AMRAPs, 4 days');
            await expect(plans.nth(3)).toHaveAccessibleName('No equipment, 3 days');

            await page.getByRole('switch', { name: 'Only what I have' }).click();
            await expect(plans).toHaveCount(1);
            await expect(plans).toHaveAccessibleName('No equipment, 3 days');
            await expect(page.getByText("6 more need equipment you haven't picked.")).toBeVisible();

            const tabata = plans.getByRole('link', { name: /^Tabata/ });
            await tabata.click();
            await expect(page).toHaveURL(/\/ready-made-plans\/tabata/);
            await expect(
                page.getByRole('button', { name: /Add and start|Add to my workouts/ })
            ).toHaveCount(0);

            // Back to the plans, with focus on the link it came from
            await app.backLink(/Plans$/).click();
            await expect(page).toHaveURL('/ready-made-plans');
            await expect(tabata).toBeFocused();
        }
    );
});

test.describe('a ready-made plan over my own', () => {
    test.use({
        storage: { ...seed.workouts([legs]), ...seed.plan({ sat: ['legs'] }) },
    });

    test(
        'REG-PLAN-06 using a ready-made plan over an existing one',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/ready-made-plans');
            await page.getByRole('button', { name: 'Use Dumbbells at home, 4 days' }).click();
            await expect(page).toHaveURL('/home');
            await expect(app.undoBar).toContainText(
                'Your week is planned: Dumbbells at home, 4 days'
            );
            const plan = await app.stored<{ days: string[][] }>('week-plan');
            expect(plan?.days).toEqual([
                ['builtin:dumbbell-upper'],
                ['builtin:dumbbell-lower'],
                ['builtin:mobility-flow'],
                ['builtin:dumbbell-upper'],
                ['builtin:dumbbell-lower'],
                ['builtin:full-body-stretch'],
                [],
            ]);
            // Planned as they are: nothing added to my workouts
            expect((await app.stored<unknown[]>('workouts'))?.length).toBe(1);

            await app.undo.click();
            const undone = await app.stored<{ days: string[][] }>('week-plan');
            expect(undone?.days[5]).toEqual(['legs']);
        }
    );
});

test.describe('a missed workout', () => {
    test.use({ storage: { ...seed.workouts([legs, push]), ...seed.plan({ tue: ['legs'] }) } });

    test(
        'REG-PLAN-09 do a missed workout today instead, this week only, then put it back',
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/plan');
            const tuesday = await show(page, 'Tuesday');
            await expect(tuesday).toContainText('Missed');

            await tuesday.getByRole('button', { name: 'Legs', exact: true }).click();
            await page.getByRole('button', { name: 'Do it today instead' }).click();
            await expect(tuesday).toContainText('Nothing planned');
            await expect(app.undoBar).toContainText('Legs moved to today');
            const today = await show(page, 'Wednesday · today');
            await expect(today).toContainText('From Tuesday, this week');
            await expect(today).toContainText('Due');

            // Today has it due, saying where from
            await app.goto('/home');
            const due = page.getByRole('tabpanel', { name: 'Wednesday 11 Today' });
            await expect(due).toContainText('Moved from Tuesday');

            await app.goto('/plan');
            await today.getByRole('button', { name: /^Legs/ }).click();
            await page.getByRole('button', { name: 'Put back on Tuesday' }).click();
            // Tuesday's shown, with it back on it
            await expect(tuesday).toContainText('Missed');
        }
    );

    test(
        "REG-PLAN-12 do a missed workout today from Today's week, then Undo",
        { tag: '@p2' },
        async ({ app, page }) => {
            await app.goto('/home');
            const week = page.getByRole('region', { name: 'This week' });
            await week.getByRole('tab', { name: /^Tuesday/ }).click();
            const tuesday = week.getByRole('tabpanel', { name: 'Tuesday 10' });
            await expect(tuesday.getByRole('link', { name: /^Legs/ })).toContainText('Missed');

            await tuesday.getByRole('button', { name: 'Do it today: Legs' }).click();
            const today = week.getByRole('tabpanel', { name: 'Wednesday 11 Today' });
            await expect(today).toContainText('Moved from Tuesday');
            await expect(today.getByRole('button', { name: 'Start Legs' })).toBeVisible();
            await expect(app.undoBar).toContainText('Legs moved to today');
            await expect(app.undo).toBeFocused();

            await app.undo.click();
            await expect(tuesday.getByRole('link', { name: /^Legs/ })).toContainText('Missed');
            await expect(tuesday.getByRole('button', { name: 'Do it today: Legs' })).toBeFocused();
        }
    );
});

test.describe('swapping two days', () => {
    test.use({
        storage: { ...seed.workouts([legs, push]), ...seed.plan({ thu: ['legs'], sat: ['push'] }) },
    });

    test('REG-PLAN-10 swap two days, then Undo', { tag: '@p2' }, async ({ app, page }) => {
        await app.goto('/plan');
        const thursday = await show(page, 'Thursday');
        const pick = thursday.getByRole('button', { name: 'Swap Thursday with another day' });

        await pick.click();
        await expect(pick).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByText('Now pick the day to swap Thursday with.')).toBeVisible();
        await expect
            .poll(() => app.announcements())
            .toContain('Thursday picked. Now pick the day to swap it with.');
        await tab(page, 'Saturday').click();

        await expect(day(page, 'Saturday').getByRole('listitem')).toContainText('Legs');
        await expect(app.undoBar).toContainText('Thursday and Saturday swapped');
        await expect(app.undo).toBeFocused();
        const plan = await app.stored<{ days: string[][] }>('week-plan');
        expect(plan?.days[3]).toEqual(['push']);

        await app.undo.click();
        await expect(thursday.getByRole('listitem')).toContainText('Legs');
        await expect(pick).toBeFocused();
        await expect(await show(page, 'Saturday')).toContainText('Push');
    });
});
