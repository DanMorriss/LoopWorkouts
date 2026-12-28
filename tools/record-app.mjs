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

/** Runs in a blank page: draws the frames at an even rate and encodes them as H.264. */
async function encodeInPage({ frames, times, zoom, count, fps, width, height }) {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    const chunks = [];
    let description;
    let failed;
    const encoder = new VideoEncoder({
        output(chunk, meta) {
            const bytes = new Uint8Array(chunk.byteLength);
            chunk.copyTo(bytes);
            chunks.push({ data: bytes.toBase64(), key: chunk.type === 'key' });
            description ??= meta?.decoderConfig?.description;
        },
        error: (error) => (failed = error),
    });
    encoder.configure({
        codec: 'avc1.640028',
        width,
        height,
        framerate: fps,
        bitrate: 12_000_000,
        // No frames out of order, so the file needs no table of when each is shown
        latencyMode: 'realtime',
        avc: { format: 'avc' },
    });
    let image;
    let drawn = -1;
    for (let i = 0; i < count; i++) {
        let latest = drawn;
        while (latest + 1 < frames.length && (latest < 0 || times[latest + 1] <= i / fps)) {
            latest++;
        }
        if (latest !== drawn) {
            const jpeg = new Blob([Uint8Array.fromBase64(frames[latest])], { type: 'image/jpeg' });
            image?.close();
            image = await createImageBitmap(jpeg);
            drawn = latest;
        }
        const along = zoom
            ? Math.min(Math.max((i / fps - zoom.from) / (zoom.to - zoom.from), 0), 1)
            : 0;
        const scale = 1 + ((zoom?.scale ?? 1) - 1) * along * along * (3 - 2 * along);
        // The point zoomed in on ends up in the middle, or as near as the edges let it
        const offset = (point, size) =>
            -Math.min(Math.max(point * scale - 0.5, 0), scale - 1) * size;
        context.imageSmoothingQuality = 'high';
        context.drawImage(
            image,
            offset(zoom?.x ?? 0, width),
            offset(zoom?.y ?? 0, height),
            width * scale,
            height * scale
        );
        const frame = new VideoFrame(canvas, {
            timestamp: Math.round((i * 1e6) / fps),
            duration: Math.round(1e6 / fps),
        });
        encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();
        while (encoder.encodeQueueSize > 8) {
            await new Promise((resolve) => setTimeout(resolve, 2));
        }
    }
    await encoder.flush();
    if (failed) {
        throw failed;
    }
    return { chunks, description: new Uint8Array(description).toBase64() };
}

const u16 = (...values) => Buffer.concat(values.map((v) => Buffer.from([(v >> 8) & 255, v & 255])));
const u32 = (...values) =>
    Buffer.concat(
        values.map((value) => {
            const bytes = Buffer.alloc(4);
            bytes.writeUInt32BE(value);
            return bytes;
        })
    );
const box = (type, ...parts) => {
    const body = Buffer.concat(parts);
    return Buffer.concat([u32(body.length + 8), Buffer.from(type), body]);
};

/** An MP4 file of one H.264 track, its frames at an even rate. */
function mp4({ samples, keys, avcC, fps, width, height }) {
    const TICKS = 1000;
    const total = samples.length * TICKS;
    const timescale = fps * TICKS;
    const matrix = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
    const ftyp = box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41'));
    const avc1 = box(
        'avc1',
        u32(0),
        u16(0, 1),
        Buffer.alloc(16),
        u16(width, height),
        u32(0x480000, 0x480000, 0),
        u16(1),
        Buffer.alloc(32),
        u16(24, 0xffff),
        box('avcC', avcC)
    );
    const moov = (offset) =>
        box(
            'moov',
            box(
                'mvhd',
                u32(0, 0, 0, timescale, total, 0x10000),
                u16(0x100, 0),
                u32(0, 0),
                matrix,
                Buffer.alloc(24),
                u32(2)
            ),
            box(
                'trak',
                box(
                    'tkhd',
                    u32(3, 0, 0, 1, 0, total, 0, 0),
                    u16(0, 0, 0, 0),
                    matrix,
                    u32(width * 65536, height * 65536)
                ),
                box(
                    'mdia',
                    box('mdhd', u32(0, 0, 0, timescale, total), u16(0x55c4, 0)),
                    box(
                        'hdlr',
                        u32(0, 0),
                        Buffer.from('vide'),
                        u32(0, 0, 0),
                        Buffer.from('Video\0')
                    ),
                    box(
                        'minf',
                        box('vmhd', u32(1), u16(0, 0, 0, 0)),
                        box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
                        box(
                            'stbl',
                            box('stsd', u32(0, 1), avc1),
                            box('stts', u32(0, 1, samples.length, TICKS)),
                            box('stss', u32(0, keys.length, ...keys)),
                            box('stsc', u32(0, 1, 1, samples.length, 1)),
                            box('stsz', u32(0, 0, samples.length, ...samples.map((s) => s.length))),
                            box('stco', u32(0, 1, offset))
                        )
                    )
                )
            )
        );
    // The index goes first, so it plays before it's all loaded; its size doesn't depend on
    // the offset it holds
    const offset = ftyp.length + moov(0).length + 8;
    return Buffer.concat([ftyp, moov(offset), box('mdat', ...samples)]);
}

async function encode(browser, { frames, seconds, from }, zoom) {
    const page = await browser.newPage();
    // Any page of the server's: the encoder is only there on a secure origin
    await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
    await page.goto(ORIGIN);
    const { chunks, description } = await page.evaluate(encodeInPage, {
        frames: frames.map((frame) => frame.data),
        times: frames.map((frame) => frame.time - from),
        zoom,
        count: Math.floor(seconds * FPS),
        fps: FPS,
        width: WIDTH,
        height: HEIGHT,
    });
    await page.close();
    return mp4({
        samples: chunks.map((chunk) => Buffer.from(chunk.data, 'base64')),
        keys: chunks.flatMap((chunk, i) => (chunk.key ? [i + 1] : [])),
        avcC: Buffer.from(description, 'base64'),
        fps: FPS,
        width: WIDTH,
        height: HEIGHT,
    });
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
        await writeFile(file, await encode(browser, shot, zoom));
        const rate = Math.round(shot.frames.length / shot.seconds);
        console.log(`${file}: ${shot.seconds.toFixed(1)}s, filmed at ${rate} frames a second`);
    }
} finally {
    await browser.close();
    server.kill();
}
