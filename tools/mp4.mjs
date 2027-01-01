// Makes MP4s (H.264) of pictures, for the tools that film the app (record-app.mjs and
// shoot-sales-page.mjs). Google Chrome does the encoding: Playwright's Chromium can't.

/** Runs in a blank page: draws the frames at an even rate and encodes them as H.264. */
async function encodeInPage({ frames, times, zoom, count, fps, width, height, bitrate }) {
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
        bitrate,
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

/**
 * Makes an MP4 of `frames`: JPEGs in base 64, each shown from its time (`times`, in seconds).
 * `origin` is any page of a local server's, as the encoder is only there on a secure origin.
 */
export async function encode(
    browser,
    origin,
    { frames, times, seconds, zoom, fps, width, height, bitrate = 12_000_000 }
) {
    const page = await browser.newPage();
    await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
    await page.goto(origin);
    const { chunks, description } = await page.evaluate(encodeInPage, {
        frames,
        times,
        zoom,
        count: Math.round(seconds * fps),
        fps,
        width,
        height,
        bitrate,
    });
    await page.close();
    return mp4({
        samples: chunks.map((chunk) => Buffer.from(chunk.data, 'base64')),
        keys: chunks.flatMap((chunk, i) => (chunk.key ? [i + 1] : [])),
        avcC: Buffer.from(description, 'base64'),
        fps,
        width,
        height,
    });
}
