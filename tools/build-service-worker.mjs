// Gives the site its service worker, so it opens with no signal: Angular's own
// (@angular/service-worker), with the list of this build's files, ngsw.json, it keeps. Run last
// by `npm run build:site`, as the list has each file's hash. The iPhone and Android apps are
// built without it, as they have their files in them.
//
// `SERVICE_WORKER=off` builds the way out instead: a worker that removes itself and what's
// kept from every device that has one. Deleting the files wouldn't do it, as Vercel answers for
// a missing file with a page (docs/features/home-and-navigation.md).
//
// `node tools/build-service-worker.mjs [folder]`, the folder being dist/loop-workouts.
import { createHash } from 'node:crypto';
import {
    copyFileSync,
    existsSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Generator } from '@angular/service-worker/config';

const dist = process.argv[2] ?? new URL('../dist/loop-workouts/', import.meta.url).pathname;
const site = join(dist, 'browser');
if (!existsSync(join(site, 'app.html'))) {
    console.error('build-service-worker: run `npm run build:site`, which puts the site together');
    process.exit(1);
}
const from = createRequire(import.meta.url).resolve;
const worker = (name) =>
    copyFileSync(from(`@angular/service-worker/${name}`), join(site, 'ngsw-worker.js'));

if (process.env.SERVICE_WORKER === 'off') {
    worker('safety-worker.js');
    rmSync(join(site, 'ngsw.json'), { force: true });
    console.log('build-service-worker: off, and removed from devices that have it');
    process.exit(0);
}

// The 3D figure is a third of the code, so it's kept only once a demo's been seen: its worker,
// and the chunk with Three.js in it, for browsers that can't draw in a worker
const { outputs } = JSON.parse(readFileSync(join(dist, 'browser-stats.json'), 'utf8'));
const three = Object.entries(outputs)
    .filter(([, { inputs }]) =>
        Object.keys(inputs ?? {}).some((input) => input.includes('node_modules/three/'))
    )
    .map(([path]) => `/${path.split('/').pop()}`);
if (!three.length) {
    console.error('build-service-worker: no chunk with Three.js in browser-stats.json');
    process.exit(1);
}
const figure = ['/worker-*.js', ...three];

const files = {
    list: async () =>
        readdirSync(site, { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => join(entry.parentPath, entry.name).slice(site.length)),
    read: async (path) => readFileSync(join(site, path), 'utf8'),
    hash: async (path) =>
        createHash('sha1')
            .update(readFileSync(join(site, path)))
            .digest('hex'),
};
const manifest = await new Generator(files, '/').process({
    // What any page but / opens, as vercel.json has it
    index: '/app.html',
    assetGroups: [
        {
            name: 'app',
            installMode: 'prefetch',
            resources: {
                files: [
                    '/app.html',
                    '/index.html',
                    '/*.js',
                    '/*.css',
                    '/fonts/**',
                    '/glass/**',
                    '/favicon.*',
                    '/manifest.webmanifest',
                    '!/ngsw-worker.js',
                    ...figure.map((file) => `!${file}`),
                ],
            },
        },
        {
            name: 'once-seen',
            installMode: 'lazy',
            // Those a device has are fetched with a new version, so they're still there offline
            updateMode: 'prefetch',
            resources: { files: [...figure, '/sales/**', '!/sales/*.mp4'] },
        },
    ],
});

// The sales page is asked for as /, which goes on to the app for anyone using it
const [app] = manifest.assetGroups;
app.urls = app.urls.map((url) => (url === '/index.html' ? '/' : url));
manifest.hashTable['/'] = manifest.hashTable['/index.html'];
delete manifest.hashTable['/index.html'];

worker('ngsw-worker.js');
writeFileSync(join(site, 'ngsw.json'), JSON.stringify(manifest));
const size = app.urls.reduce(
    (sum, url) => sum + readFileSync(join(site, url === '/' ? 'index.html' : url)).length,
    0
);
console.log(
    `build-service-worker: ${app.urls.length} files kept for offline (${(size / 1e6).toFixed(1)} MB)`
);
