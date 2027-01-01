import type { Page } from '@playwright/test';
import { test as base, expect, reps, seed, workout } from './fixtures';
import { Site } from './site';
import { WorkoutPage } from './workout-page';

// Opening with no signal, and new versions (NAV-10): REG-OFF in docs/regression-tests.md. Each
// test has a copy of the build on a server of its own (site.ts), with the service worker, which
// the other tests go without.

const test = base.extend<{ site: Site }>({
    baseURL: async ({}, use, { parallelIndex }) => {
        await use(`http://127.0.0.1:${4310 + parallelIndex}`);
    },
    site: [
        async ({ baseURL }, use) => {
            const site = new Site(Number(new URL(baseURL!).port));
            await site.start();
            await use(site);
            await site.remove();
        },
        { auto: true },
    ],
});
// The worker fetches once the page has settled, which can be half a minute
test.slow();
test.use({
    serviceWorkers: 'allow',
    // The service worker has the real time, so the page does too
    now: null,
    storage: seed.workouts([workout('Legs', { steps: [reps(8, 'Squats')] })]),
});

/** How many versions of the app are kept whole, every file of them. */
const versionsKept = (page: Page) =>
    page.evaluate(async () => {
        const names = (await caches.keys()).filter((name) => name.endsWith(':assets:app:cache'));
        const { assetGroups } = (await (await fetch('/ngsw.json')).json()) as {
            assetGroups: { urls: string[] }[];
        };
        const sizes = await Promise.all(
            names.map(async (name) => (await (await caches.open(name)).keys()).length)
        );
        return sizes.filter((size) => size >= assetGroups[0].urls.length).length;
    });
/** Waits for the app to be kept: its files are fetched once the page has settled. */
async function kept(page: Page, versions = 1) {
    await expect.poll(() => versionsKept(page), { timeout: 45_000 }).toBe(versions);
}
const version = (page: Page) =>
    page.evaluate(() => document.documentElement.dataset['version'] ?? null);

test(
    'REG-OFF-01 opens with no signal, on pages not opened before (NAV-10)',
    { tag: '@p1' },
    async ({ app, page, site }) => {
        await app.goto('/home');
        await kept(page);
        await site.stop();

        await app.goto('/history');
        await expect(app.heading('Progress')).toBeVisible();
        for (const label of ['Workouts', 'Exercises', 'You'] as const) {
            await app.tab(label).click();
            await expect(app.heading(label)).toBeVisible();
        }
        // The address someone types goes on to the app, and its deep links open
        await page.goto('/');
        await expect(page).toHaveURL('/home');
        await app.goto('/exercises/push-up');
        await expect(app.heading('Push-up')).toBeVisible();

        await app.goto('/library');
        const run = new WorkoutPage(page);
        await run.startFromLibrary('Legs');
        await expect(run.pause).toBeVisible();
    }
);

test(
    'REG-OFF-02 someone new still gets the sales page, and is kept nothing (NAV-10, SAL-1)',
    { tag: '@p2' },
    async ({ page, app }) => {
        await app.goto('/home');
        await kept(page);
        await page.goto('/?about');
        await expect(page.getByRole('link', { name: 'Open the app' })).toBeVisible();

        const other = await page
            .context()
            .browser()!
            .newContext({
                serviceWorkers: 'allow',
                storageState: { cookies: [], origins: [] },
            });
        const visitor = await other.newPage();
        await visitor.goto(new URL('/', page.url()).href);
        await expect(visitor.getByRole('link', { name: 'Start free' }).first()).toBeVisible();
        expect(
            await visitor.evaluate(
                async () => (await navigator.serviceWorker.getRegistrations()).length
            )
        ).toBe(0);
        await other.close();
    }
);

test(
    "REG-OFF-06 an exercise's 3D figure is kept once it's been seen (NAV-10)",
    { tag: '@p2' },
    async ({ app, page }) => {
        const figures = () =>
            page.evaluate(async () => {
                const names = (await caches.keys()).filter((name) =>
                    name.endsWith(':assets:once-seen:cache')
                );
                const kept = await Promise.all(
                    names.map(async (name) => (await caches.open(name)).keys())
                );
                return kept.flat().filter(({ url }) => /\/worker-[^/]+\.js$/.test(url)).length;
            });
        await app.goto('/home');
        await kept(page);
        expect(await figures()).toBe(0);

        await app.goto('/exercises/push-up');
        await expect.poll(figures, { timeout: 20_000 }).toBe(1);
    }
);

test(
    'REG-OFF-03 says a new version is ready, but not mid-workout (NAV-10)',
    { tag: '@p1' },
    async ({ app, page, site }) => {
        await app.goto('/home');
        await kept(page);
        site.release('two');

        // Opened again, it's the version kept, while the new one's fetched
        await app.goto('/library');
        expect(await version(page)).toBeNull();
        const run = new WorkoutPage(page);
        await run.startFromLibrary('Legs');
        await kept(page, 2);
        await expect(app.undoBar).toHaveCount(0);

        await run.endWorkout();
        await run.summaryDone.click();
        await expect(app.undoBar).toContainText('A new version is ready.');
        // Going about the app takes it away, as it starts by itself the next time it's opened
        await app.tab('Today').click();
        await expect(app.undoBar).toHaveCount(0);
        await app.goto('/home');
        expect(await version(page)).toBe('two');
    }
);

test(
    'REG-OFF-04 Refresh starts the new version (NAV-10)',
    { tag: '@p1' },
    async ({ app, page, site }) => {
        await app.goto('/home');
        await kept(page);
        site.release('two');
        await app.goto('/home');

        await expect(app.undoBar).toContainText('A new version is ready.', { timeout: 45_000 });
        expect(await app.announcements()).toContain('A new version is ready.');
        await page.getByRole('button', { name: 'Refresh' }).click();

        await expect.poll(() => version(page)).toBe('two');
        await app.ready();
        await expect(page.getByRole('button', { name: 'Refresh' })).toHaveCount(0);
    }
);

test(
    'REG-OFF-05 turned off, it goes from devices that have it (NAV-10)',
    { tag: '@p1' },
    async ({ app, page, site }) => {
        await app.goto('/home');
        await kept(page);
        site.turnOff();

        await app.goto('/home');
        await expect
            .poll(
                () =>
                    page.evaluate(
                        async () =>
                            (await caches.keys()).filter((name) => /^ngsw:/.test(name)).length
                    ),
                { timeout: 30_000 }
            )
            .toBe(0);
        await app.goto('/library');
        await expect(app.heading('Workouts')).toBeVisible();
    }
);
