import { expect, test } from './fixtures';

// A device opening the app for the first time (NAV-3, NAV-4), with nothing set up for it
test.use({ onboarding: 'show' });

test('a new device is welcomed, goes on as a guest and can skip the setup', async ({
    app,
    page,
    network,
}) => {
    await app.goto('/home');

    await expect(page).toHaveURL('/welcome');
    await expect(
        page.getByRole('heading', { name: 'Keep your workouts on every device' })
    ).toBeVisible();
    // No tab bar on the welcome screen: it's one choice
    await expect(app.tabBar).toBeHidden();

    await page.getByRole('button', { name: 'Start without an account' }).click();

    await expect(page).toHaveURL('/welcome/setup');
    await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();

    await page.getByRole('button', { name: 'Skip for now' }).click();

    await expect(page).toHaveURL('/home');
    await expect(app.tab('Today')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('dialog', { name: 'Today' })).toBeVisible();
    expect(await app.storageItem('welcomed')).toBe('guest');

    // Not asked again
    await app.reload();
    await expect(page).toHaveURL('/home');

    // A guest never talks to Supabase
    expect(network.supabase).toEqual([]);
});

test.describe('a device in use before the setup came in', () => {
    // Welcomed and past the tour, but never asked for a name
    test.use({ storage: { welcomed: 'guest', tour: 'seen' } });

    test('Today asks for a name, greets you by it and stops asking', async ({ app, page }) => {
        await app.goto('/home');
        const card = page.getByRole('region', { name: 'What should we call you?' });
        await card.getByRole('textbox', { name: 'Your name' }).fill('Sam');
        await card.getByRole('button', { name: 'Save' }).click();

        const greeting = page.getByRole('heading', { name: /^Good \w+, Sam$/ });
        await expect(greeting).toBeFocused();
        await expect(card).toBeHidden();

        await app.reload();
        await expect(greeting).toBeVisible();
        await expect(card).toBeHidden();
    });
});
