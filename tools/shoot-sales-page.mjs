// Photographs the app for the sales page (src/sales/), and films the kettlebell swing's figure:
// src/sales/images/*.webp and swing.mp4. The screens are the real app's; the history on the phone is made up, as the page says. Run it again when a screen
// it shows changes. Needs a production build (npm run build) and Google Chrome,
// which is quicker than Playwright's Chromium at drawing the workout's glass.
// Usage: node tools/shoot-sales-page.mjs
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { encode } from './mp4.mjs';
import { done, goTo, main, phone, prepare, start, summary, wait } from './phone.mjs';

// Not 4300, the end-to-end tests' (see CLAUDE.md)
const PORT = 4411;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const OUT = new URL('../src/sales/images/', import.meta.url);

/** One swing, in milliseconds: its frames in built-in-exercise-motion.ts, added up. */
const SWING_MS = 1300;
const FPS = 30;
/** The part of the screen the page shows of it (sales.scss), at two pixels to one. */
const SWING = { width: 390, height: 564 };

/**
 * Runs in the page before the app: once `stepBy` is called, time is only what it's moved on by,
 * so each frame of the figure can be photographed however long it takes to draw.
 */
function stepped() {
    const frame = window.requestAnimationFrame.bind(window);
    let waiting = new Map();
    let now = null;
    let id = 1e6;
    window.requestAnimationFrame = (then) => {
        if (now === null) {
            return frame((time) => (now === null ? then(time) : waiting.set(id++, then)));
        }
        waiting.set(++id, then);
        return id;
    };
    const cancel = window.cancelAnimationFrame.bind(window);
    window.cancelAnimationFrame = (which) => waiting.delete(which) || cancel(which);
    window.stepBy = async (ms) => {
        now = (now ?? performance.now()) + ms;
        const ready = [...waiting.values()];
        waiting = new Map();
        ready.forEach((then) => then(now));
        // Drawn in a worker, and shown a moment after
        await new Promise((resolve) => setTimeout(resolve, 90));
    };
}

/** The app's own Turn and Pause left out, as the page has a Pause of its own there. */
const withoutControls = (page) =>
    page.addStyleTag({ content: '.demo__controls { visibility: hidden }' });

/** Films one swing, for the page to play round and round. */
async function swing(context) {
    const page = await context.newPage();
    await page.addInitScript(stepped);
    await page.goto(`${ORIGIN}/exercises/kettlebell-swing`);
    await wait(3500);
    await withoutControls(page);
    await page.evaluate(() => window.stepBy(0));
    const count = Math.round((SWING_MS / 1000) * FPS);
    const frames = [];
    for (let i = 0; i < count; i++) {
        await page.evaluate((ms) => window.stepBy(ms), SWING_MS / count);
        const shot = await page.screenshot({
            type: 'jpeg',
            quality: 95,
            clip: { x: 0, y: 0, ...SWING },
        });
        frames.push(shot.toString('base64'));
    }
    const video = await encode(browser, ORIGIN, {
        frames,
        times: frames.map((_, i) => i / FPS),
        seconds: count / FPS,
        fps: FPS,
        width: SWING.width * 2,
        height: SWING.height * 2,
        bitrate: 1_500_000,
    });
    await writeFile(new URL('swing.mp4', OUT), video);
    console.log(
        `src/sales/images/swing.mp4: ${Math.round(video.length / 1024)} kB, ${count} frames`
    );
}

/** Each picture: how to get to its screen. */
const SHOTS = {
    async best(page) {
        await start(page, ORIGIN, 'Kettlebell full body');
        const last = main(page).getByRole('button', { name: /^Done\. Next: finish/i });
        await goTo(page, () => last.isVisible());
        await done(page).tap();
        await summary(page).waitFor();
        // Its new bests and what to try next, rather than the time it took
        await summary(page)
            .getByText('Since last time')
            .evaluate((el) => {
                el.style.scrollMarginTop = '3rem';
                el.scrollIntoView();
            });
    },
    async demo(page) {
        await page.goto(`${ORIGIN}/exercises/kettlebell-swing`);
        await withoutControls(page);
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
        await context.addInitScript(prepare, phone({ weeks: 3, bell: 16, short: 1 }));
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
    // On its own, so the pictures don't hold up its frames
    const context = await browser.newContext({
        viewport: { width: 390, height: 780 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        locale: 'en-GB',
        timezoneId: 'Europe/London',
        serviceWorkers: 'block',
    });
    await context.addInitScript(prepare, phone({ weeks: 3, bell: 16, short: 1 }));
    await swing(context);
} finally {
    await browser.close();
    server.kill();
}
