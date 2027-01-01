// Films the app running, for the videos in docs/marketing-posts.md: upright 1080 x 1920 MP4s.
// The screens are the real app's; the history on the phone is made up for the camera, the clock
// is moved on between sets so a workout lasts as long as a real one, and a ring marks each tap.
// Needs a production build (npm run build) and Google Chrome, which encodes the MP4 (the
// Chromium that Playwright brings can't).
// Usage: node tools/record-app.mjs <out-dir> [clip]...   (every clip if none is named)
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { encode } from './mp4.mjs';
import {
    done,
    goTo,
    main,
    onStep,
    phone,
    prepare,
    skipRest,
    start,
    summary,
    wait,
} from './phone.mjs';

// Not 4300, the end-to-end tests' (see CLAUDE.md)
const PORT = 4410;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const FPS = 30;
const SCALE = 2.5;
const [WIDTH, HEIGHT] = [1080, 1920];

/**
 * Each clip: how to get to it, off camera, then what's filmed. `zoom` moves in on a point
 * (`x` and `y`, as parts of the screen) between two times, in seconds; its clip is filmed that
 * much larger, so it stays sharp.
 */
const CLIPS = {
    '1-last-time': {
        // On "Last time", under the weight
        zoom: { scale: 1.8, x: 0.5, y: 0.52, from: 1.2, to: 2.8 },
        async before(page) {
            await start(page, ORIGIN, 'Kettlebell full body');
            await goTo(page, onStep(page, 'Kettlebell swing'));
        },
        async film() {
            await wait(6000);
        },
    },
    '1-new-best': {
        // On the first of the bests, once the summary's open
        zoom: { scale: 1.5, x: 0.04, y: 0.42, from: 3, to: 4.6 },
        async before(page) {
            await start(page, ORIGIN, 'Kettlebell full body');
            // Stops on the last set, whose Done opens the summary
            const last = main(page).getByRole('button', { name: /^Done\. Next: finish/i });
            await goTo(page, () => last.isVisible());
        },
        async film(page) {
            await wait(1000);
            await done(page).tap();
            await summary(page).waitFor();
            await wait(6000);
        },
    },
    '2-waits-then-rests': {
        async before(page) {
            await start(page, ORIGIN, 'Kettlebell full body');
            await goTo(page, onStep(page, 'Kettlebell swing'));
        },
        async film(page) {
            await wait(4000);
            await done(page).tap();
            await wait(6000);
        },
    },
    '3-pyramid': {
        async before(page) {
            await start(page, ORIGIN, 'Push-up pyramid');
            await wait(900);
        },
        async film(page) {
            // Quicker each round, the rests skipped
            for (const pause of [1100, 800, 600, 450]) {
                for (let step = 0; step < 3; step++) {
                    await wait(pause);
                    await done(page).tap();
                }
                await skipRest(page).waitFor();
                await wait(500);
                await skipRest(page).tap();
                await done(page).waitFor();
            }
            await wait(600);
        },
    },
};

// Filming

/** Films the page while `action` runs: its frames as JPEGs, each with its time in seconds. */
async function film(page, action, larger) {
    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
        frames.push({ data, time: metadata.timestamp });
        cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
    });
    const from = Date.now() / 1000;
    await cdp.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 95,
        maxWidth: WIDTH * larger,
        maxHeight: HEIGHT * larger,
    });
    await action();
    const to = Date.now() / 1000;
    await cdp.send('Page.stopScreencast');
    await cdp.detach();
    return { frames, seconds: to - Math.max(from, frames[0].time), from: frames[0].time };
}

const [out, ...named] = process.argv.slice(2);
const unknown = named.filter((name) => !(name in CLIPS));
if (!out || unknown.length) {
    console.error(
        `Usage: node tools/record-app.mjs <out-dir> [${Object.keys(CLIPS).join('|')}]...`
    );
    process.exit(1);
}
await mkdir(out, { recursive: true });

const server = spawn(process.execPath, ['e2e/serve.mts', String(PORT)], { stdio: 'inherit' });
const browser = await chromium.launch({ channel: 'chrome' });
try {
    await wait(700);
    const names = named.length ? named : Object.keys(CLIPS);
    // Got ready side by side, but filmed one at a time, so none takes another's frames
    const ready = names.map(async (name) => {
        const context = await browser.newContext({
            viewport: { width: WIDTH / SCALE, height: HEIGHT / SCALE },
            deviceScaleFactor: SCALE * (CLIPS[name].zoom?.scale ?? 1),
            isMobile: true,
            hasTouch: true,
            locale: 'en-GB',
            timezoneId: 'Europe/London',
            serviceWorkers: 'block',
        });
        await context.addInitScript(prepare, phone());
        const page = await context.newPage();
        await CLIPS[name].before(page);
        return page;
    });
    const pages = await Promise.all(ready);
    for (const [i, name] of names.entries()) {
        const page = pages[i];
        await page.bringToFront();
        const { zoom, film: action } = CLIPS[name];
        const shot = await film(page, () => action(page), zoom?.scale ?? 1);
        await page.context().close();
        const file = path.join(out, `${name}.mp4`);
        const video = await encode(browser, ORIGIN, {
            frames: shot.frames.map((frame) => frame.data),
            times: shot.frames.map((frame) => frame.time - shot.from),
            seconds: Math.floor(shot.seconds * FPS) / FPS,
            zoom,
            fps: FPS,
            width: WIDTH,
            height: HEIGHT,
        });
        await writeFile(file, video);
        const rate = Math.round(shot.frames.length / shot.seconds);
        console.log(`${file}: ${shot.seconds.toFixed(1)}s, filmed at ${rate} frames a second`);
    }
} finally {
    await browser.close();
    server.kill();
}
