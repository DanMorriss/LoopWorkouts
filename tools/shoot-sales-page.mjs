// Photographs the app for the sales page (src/sales/): src/sales/images/*.webp. The screens are the
// real app's; the history on the phone is made up, as the page says. Run it again when a screen
// it shows changes. Needs a production build (npm run build) and Google Chrome,
// which is quicker than Playwright's Chromium at drawing the workout's glass.
// Usage: node tools/shoot-sales-page.mjs
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { done, goTo, main, phone, prepare, start, summary, wait } from './phone.mjs';

// Not 4300, the end-to-end tests' (see CLAUDE.md)
const PORT = 4411;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const OUT = new URL('../src/sales/images/', import.meta.url);

/** Each picture: how to get to its screen. */
const SHOTS = {
    async best(page) {
        await start(page, ORIGIN, 'Kettlebell full body');
        const last = main(page).getByRole('button', { name: /^Done\. Next: finish/i });
        await goTo(page, () => last.isVisible());
        await done(page).tap();
        await summary(page).waitFor();
    },
    async demo(page) {
        await page.goto(`${ORIGIN}/exercises/kettlebell-swing`);
    },
};

const server = spawn(process.execPath, ['e2e/serve.mts', String(PORT)], { stdio: 'inherit' });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    await wait(700);
    await mkdir(OUT, { recursive: true });
    const shots = Object.entries(SHOTS).map(async ([name, open]) => {
        const context = await browser.newContext({
            viewport: { width: 390, height: 780 },
            deviceScaleFactor: 2,
            isMobile: true,
            hasTouch: true,
            locale: 'en-GB',
            timezoneId: 'Europe/London',
        });
        await context.addInitScript(prepare, phone(3));
        const page = await context.newPage();
        await open(page);
        // Everything's settled, and the demo's figure drawn
        await wait(3500);
        const png = (await page.screenshot()).toString('base64');
        const blank = await context.newPage();
        const webp = await blank.evaluate(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [image.width, image.height];
            canvas.getContext('2d').drawImage(image, 0, 0);
            return canvas.toDataURL('image/webp', 0.82).split(',')[1];
        }, png);
        await writeFile(new URL(`${name}.webp`, OUT), Buffer.from(webp, 'base64'));
        console.log(
            `src/sales/images/${name}.webp: ${Math.round((webp.length * 3) / 4 / 1024)} kB`
        );
    });
    await Promise.all(shots);
} finally {
    await browser.close();
    server.kill();
}
