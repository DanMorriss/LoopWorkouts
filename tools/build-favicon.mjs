// Draws the favicon (the ∞ and its light on the Start button's cyan, option E of the mock-ups)
// into public/: favicon.svg, favicon.ico (16, 32 and 48 px), apple-touch-icon.png (180 px), and
// icon-192.png and icon-512.png for manifest.webmanifest. With --app, it also draws the iPhone
// and Android apps' icons and splash screens over theirs in ios/ and android/ (docs/native-apps.md).
// Run with `node tools/build-favicon.mjs public --app`. Renders with Playwright's Chromium, which
// the tests already install.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const out = process.argv[2];
const app = process.argv.includes('--app');
// The splash screens' background: the dark theme's page (`--page-bg`, and the theme-color)
const SPLASH_BG = '#070b12';
const PATH =
    'M 8 32 C 8 10, 20 10, 32 32 C 44 54, 56 54, 56 32 C 56 10, 44 10, 32 32 C 20 54, 8 54, 8 32 Z';
const F = 0.42;
const DUR = 1.5;

const browser = await chromium.launch();
const page = await browser.newPage();

const at = await page.evaluate(
    ([d, f]) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
        document.body.appendChild(svg);
        const p = path.getPointAtLength(path.getTotalLength() * f);
        return { x: +p.x.toFixed(2), y: +p.y.toFixed(2) };
    },
    [PATH, F]
);

// The motion path relative to where the light sits, so the still frame (Chrome, Safari) and
// the moving one (Firefox) agree
const relative = PATH.replace(
    /(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,
    (_, x, y) => `${+(x - at.x).toFixed(2)} ${+(y - at.y).toFixed(2)}`
);

/**
 * The logo as SVG: on its cyan tile, square (iOS and Android round it themselves), rounded or a
 * circle; or with no tile (`none`), for Android's adaptive icon, which puts its own behind it.
 */
function svg({ tile, animate }) {
    const shapes = {
        square: '<rect width="64" height="64" fill="url(#tile)"/>',
        rounded: '<rect width="64" height="64" rx="14" fill="url(#tile)"/>',
        circle: '<circle cx="32" cy="32" r="32" fill="url(#tile)"/>',
        none: '',
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#67e8f9"/>
      <stop offset="1" stop-color="#0ea5c6"/>
    </linearGradient>
    <radialGradient id="halo">
      <stop offset="0" stop-color="#fff" stop-opacity="0.9"/>
      <stop offset="0.35" stop-color="#fff" stop-opacity="0.4"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${shapes[tile]}
  <path d="${PATH}" fill="none" stroke="#032029" stroke-width="5.5" stroke-linejoin="round"/>
  <g transform="translate(${at.x} ${at.y})">
    <circle r="10" fill="url(#halo)"/>
    <circle r="4.4" fill="#fff" stroke="#032029" stroke-width="2"/>${
        animate
            ? `
    <animateMotion dur="${DUR}s" begin="-${(F * DUR).toFixed(2)}s" repeatCount="indefinite" path="${relative}"/>`
            : ''
    }
  </g>
</svg>
`;
}

writeFileSync(join(out, 'favicon.svg'), svg({ tile: 'rounded', animate: true }));

async function png(markup, size) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
        `<style>html,body{margin:0;background:transparent}</style><img src="data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}" width="${size}" height="${size}" style="display:block">`
    );
    await page.waitForFunction(() => document.querySelector('img').complete);
    return page.screenshot({
        omitBackground: true,
        clip: { x: 0, y: 0, width: size, height: size },
    });
}

const still = svg({ tile: 'rounded', animate: false });
const pngs = [];
for (const size of [16, 32, 48]) {
    pngs.push({ size, data: await png(still, size) });
}
// iOS rounds the corners itself, so the home-screen icon is square and fills the edges
const square = svg({ tile: 'square', animate: false });
writeFileSync(join(out, 'apple-touch-icon.png'), await png(square, 180));
// The manifest's, square too: Android masks them to its own shape, and the ∞ sits inside the
// middle 80% it always keeps
for (const size of [192, 512]) {
    writeFileSync(join(out, `icon-${size}.png`), await png(square, size));
}
if (app) {
    await drawApps();
}
await browser.close();

// An .ico holding PNGs, which every browser that still asks for one reads
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);
let offset = 6 + 16 * pngs.length;
const entries = pngs.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
});
writeFileSync(
    join(out, 'favicon.ico'),
    Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)])
);
console.log(
    'Wrote favicon.svg, favicon.ico, apple-touch-icon.png, icon-192.png and icon-512.png to',
    out
);

/**
 * Draws `markup` at `size` px, centred on a `width` × `height` canvas filled with
 * `background` (or left clear), and gives it as a PNG: without an alpha channel when it has a
 * background, as the App Store turns down an icon that has one.
 */
async function canvasPng(markup, { width, height, size, background }) {
    const pixels = await page.evaluate(
        async ([src, w, h, s, bg]) => {
            const img = new Image(s, s);
            img.src = src;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const context = canvas.getContext('2d');
            if (bg) {
                context.fillStyle = bg;
                context.fillRect(0, 0, w, h);
            }
            context.drawImage(img, Math.round((w - s) / 2), Math.round((h - s) / 2), s, s);
            const data = context.getImageData(0, 0, w, h).data;
            let binary = '';
            for (let i = 0; i < data.length; i += 0x8000) {
                binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
            }
            return btoa(binary);
        },
        [
            `data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`,
            width,
            height,
            size,
            background ?? null,
        ]
    );
    return encodePng(Buffer.from(pixels, 'base64'), width, height, !background);
}

/** RGBA pixels as a PNG, keeping the alpha channel or dropping it. */
function encodePng(rgba, width, height, alpha) {
    const channels = alpha ? 4 : 3;
    const rows = Buffer.alloc((width * channels + 1) * height);
    for (let y = 0, at = 0; y < height; y++) {
        rows[at++] = 0;
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            for (let c = 0; c < channels; c++) {
                rows[at++] = rgba[i + c];
            }
        }
    }
    const chunk = (type, data) => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        const body = Buffer.concat([Buffer.from(type), data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(body));
        return Buffer.concat([length, body, crc]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header[8] = 8;
    header[9] = alpha ? 6 : 2;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(rows, { level: 9 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

function crc32(bytes) {
    let crc = ~0;
    for (const byte of bytes) {
        crc ^= byte;
        for (let k = 0; k < 8; k++) {
            crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
    }
    return ~crc >>> 0;
}

/** A PNG's width and height, read from its header. */
function sizeOf(file) {
    const bytes = readFileSync(file);
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/**
 * The apps' icons and splash screens, each the size of the one it replaces: the icon on its
 * tile, and the splash the rounded icon in the middle of the dark page.
 */
async function drawApps() {
    const rounded = svg({ tile: 'rounded', animate: false });
    // iPhone: one 1024 px icon, square and opaque; the splash a 2732 px square, cropped to the
    // screen (LaunchScreen.storyboard), with the icon about 100 pt across on a phone
    const ios = 'ios/App/App/Assets.xcassets';
    writeFileSync(
        join(ios, 'AppIcon.appiconset/AppIcon-512@2x.png'),
        await canvasPng(square, { width: 1024, height: 1024, size: 1024, background: '#0ea5c6' })
    );
    const iosSplash = await canvasPng(rounded, {
        width: 2732,
        height: 2732,
        size: 360,
        background: SPLASH_BG,
    });
    for (const name of [
        'splash-2732x2732.png',
        'splash-2732x2732-1.png',
        'splash-2732x2732-2.png',
    ]) {
        writeFileSync(join(ios, 'Splash.imageset', name), iosSplash);
    }
    // Android: the old square and round icons; the adaptive icon's ∞, in the middle two
    // thirds that every launcher's mask keeps, over its cyan (drawable/ic_launcher_background.xml);
    // and the splash at each size and way round
    const res = 'android/app/src/main/res';
    const circle = svg({ tile: 'circle', animate: false });
    const bare = svg({ tile: 'none', animate: false });
    for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
        const dir = join(res, `mipmap-${density}`);
        const icon = sizeOf(join(dir, 'ic_launcher.png')).width;
        writeFileSync(
            join(dir, 'ic_launcher.png'),
            await canvasPng(rounded, { width: icon, height: icon, size: icon })
        );
        writeFileSync(
            join(dir, 'ic_launcher_round.png'),
            await canvasPng(circle, { width: icon, height: icon, size: icon })
        );
        const layer = sizeOf(join(dir, 'ic_launcher_foreground.png')).width;
        writeFileSync(
            join(dir, 'ic_launcher_foreground.png'),
            await canvasPng(bare, {
                width: layer,
                height: layer,
                size: Math.round((layer * 72) / 108),
            })
        );
    }
    const splashes = ['drawable'].concat(
        ...['port', 'land'].map((way) =>
            ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].map(
                (density) => `drawable-${way}-${density}`
            )
        )
    );
    for (const dir of splashes) {
        const file = join(res, dir, 'splash.png');
        const { width, height } = sizeOf(file);
        const size = Math.round(Math.min(width, height) * 0.28);
        writeFileSync(
            file,
            await canvasPng(rounded, { width, height, size, background: SPLASH_BG })
        );
    }
    console.log("Wrote the iPhone and Android apps' icons and splash screens");
}
