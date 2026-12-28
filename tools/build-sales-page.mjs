// Puts the sales page (src/sales/) at the site's address, and the app behind it: the app's
// index.html becomes app.html, which vercel.json serves for every other address (as
// e2e/serve.mts does), and the sales page takes its place. Run by `npm run build:site`, after
// `npm run build`; the iPhone and Android apps are built without it, as they open on the app.
//
// The page is one file, its styles and script in it, so it draws in one round trip. Angular
// compiles the styles (the `sales` bundle in angular.json); the scripts' hashes go in its
// Content-Security-Policy, as autoCsp does for the app's.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const dist = new URL('../dist/loop-workouts/browser/', import.meta.url);
const source = new URL('../src/sales/', import.meta.url);

const styles = new URL('sales.css', dist);
if (!existsSync(styles) || existsSync(new URL('app.html', dist))) {
    console.error('build-sales-page: run `npm run build` first');
    process.exit(1);
}

/** Puts `text` in the place of `marker`, which has to be there. */
function put(page, marker, text) {
    if (!page.includes(marker)) {
        console.error(`build-sales-page: no "${marker}" in src/sales/index.html`);
        process.exit(1);
    }
    return page.replace(marker, () => text);
}

let page = readFileSync(new URL('index.html', source), 'utf8');
const css = readFileSync(styles, 'utf8').trim();
page = put(page, '<!-- sales.scss -->', `<style>${css}</style>`);
page = put(
    page,
    '<!-- sales.js -->',
    `<script>${readFileSync(new URL('sales.js', source), 'utf8')}</script>`
);
const hashes = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, script]) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`
);
const policy = `script-src 'self' ${hashes.join(' ')}; object-src 'none'; base-uri 'self'`;
page = put(
    page,
    '<meta charset="utf-8" />',
    `<meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="${policy}" />`
);

rmSync(styles);
renameSync(new URL('index.html', dist), new URL('app.html', dist));
writeFileSync(new URL('index.html', dist), page);
cpSync(new URL('images/', source), new URL('sales/', dist), { recursive: true });
console.log(`build-sales-page: index.html (${(page.length / 1000).toFixed(1)} kB), app.html`);
