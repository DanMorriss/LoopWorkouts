import { expect, NOW, seed, test, timed, workout } from './fixtures';
import { FakeSupabase, signedIn } from './supabase';
import { HistoryPage } from './history-page';
import { setWheel, WorkoutPage } from './workout-page';
import { PRIVACY_NOTICE_DATE } from '../src/app/legal/notice-date';

// Calories (calories.md): REG-CAL in docs/regression-tests.md. The run works from the page's
// clock, which these move on with runFor, so nothing waits in real time.

const planks = workout('Planks', { steps: [timed(600, 'Plank', 'plank')] });

test.describe('with a body weight given', () => {
    test.use({
        storage: { ...seed.workouts([planks]), ...seed.settings({ bodyWeight: 75 }) },
    });

    test(
        'REG-CAL-01 the summary and the history estimate the calories burnt',
        { tag: '@p2' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Planks');
            await run.wait(600_000);

            // 10 minutes of planks at 4 METs and 75 kg: 50
            await expect(run.summary).toHaveAccessibleName('Workout finished');
            await expect(run.stat('Calories')).toHaveText('About 50 kcalabout 50 calories');
            await run.summaryDone.click();

            const entry = new HistoryPage(page).entry('Planks');
            // Shown at the end of its line, and heard as calories
            await expect(entry.getByText('about 50 kcal', { exact: true })).toBeVisible();
            await expect(entry).toContainText('1 round · 10:00 spent');
            await expect(entry).toContainText('about 50 calories');
            // Its afterburn after it: 15% of the 37.5 above resting, 5.6
            await expect(entry.getByText('+ 5 afterburn')).toBeVisible();
        }
    );
});

test.describe('with no body weight', () => {
    test.use({ storage: seed.workouts([planks]) });

    test(
        'REG-CAL-02 no calories without a body weight, and a way to add one',
        { tag: '@p2' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Planks');
            await run.wait(600_000);

            await expect(run.summary).toHaveAccessibleName('Workout finished');
            await expect(run.stat('Time')).toHaveText('10:00');
            await expect(run.stat('Calories')).toHaveCount(0);
            // Asked for here, not in the setup: the wheel opens on the summary, which stays
            await run.summary
                .getByRole('button', { name: 'Add your weight to see calories' })
                .click();
            const wheel = run.summary.getByRole('spinbutton', { name: 'Body weight in kilograms' });
            await expect(wheel).toBeFocused();
            await expect(run.summary).toContainText('Kept on this device only');
            await setWheel(wheel, 75, 0.5);
            await expect(run.stat('Calories')).toHaveText('About 50 kcalabout 50 calories');
            // It stays, to turn on to the right weight
            await expect(wheel).toBeFocused();
            await run.summaryDone.click();
            await expect(new HistoryPage(page).entry('Planks')).toContainText('about 50 kcal');
        }
    );
});

test.describe('with no body weight, leaving the summary', () => {
    test.use({ storage: seed.workouts([planks]) });

    test(
        'REG-CAL-04 no calories in the history without a body weight',
        { tag: '@p2' },
        async ({ app, page }) => {
            const run = new WorkoutPage(page);
            await app.goto('/library');
            await run.startFromLibrary('Planks');
            await run.wait(600_000);
            await run.summaryDone.click();
            await app.goto('/history?tab=log');
            await expect(new HistoryPage(page).entry('Planks')).not.toContainText('kcal');
        }
    );
});

test.describe('signed in, keeping the body weight with the account', () => {
    test.use({
        storage: {
            ...signedIn('me@example.com', Date.parse(NOW)),
            ...seed.settings({ bodyWeight: 80, bodyWeightUpdatedAt: Date.parse(NOW) - 60_000 }),
        },
    });

    test(
        'REG-CAL-03 consent to keeping it, sending it, and withdrawing it',
        { tag: '@p2' },
        async ({ app, page }) => {
            const supabase = new FakeSupabase(page);
            await supabase.install();
            await app.goto('/account/sync');
            const keep = page.getByRole('switch', {
                name: 'Keep my body weight with my account',
            });
            /** What Weights says under it, then back here. */
            const expectOnWeights = async (said: string) => {
                await app.backLink('You').click();
                await page.getByRole('link', { name: /^Weights/ }).click();
                await expect(page.getByText(/^For calories burnt\./)).toHaveText(said);
                // It's on this device either way
                await expect(
                    page.getByRole('spinbutton', { name: 'Body weight in kilograms' })
                ).toHaveAttribute('aria-valuenow', '80');
                await app.backLink('You').click();
                await page.getByRole('link', { name: 'Sync and privacy' }).click();
            };
            await expect(keep).not.toBeChecked();
            await expectOnWeights('For calories burnt. Kept on this device only');

            await keep.click();
            await expect(keep).toBeChecked();
            await expectOnWeights('For calories burnt. Kept with your account');
            await expect(keep).toHaveAccessibleDescription(
                /^Agreed on 11 November 2026\. It's health data/
            );
            expect(supabase.callsTo('rpc/give_body_weight_consent')[0].body).toEqual({
                notice_date: PRIVACY_NOTICE_DATE,
            });
            // Sent with the rest, as a record of its own
            await expect
                .poll(() => JSON.stringify(supabase.callsTo('rpc/push_records')))
                .toContain('"kind":"body-weight"');

            await keep.click();
            await expect(keep).not.toBeChecked();
            await expectOnWeights('For calories burnt. Kept on this device only');
            expect(supabase.callsTo('rpc/withdraw_body_weight_consent')).toHaveLength(1);
        }
    );
});
