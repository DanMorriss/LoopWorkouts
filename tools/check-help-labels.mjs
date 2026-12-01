// Checks that every label Help's answers name between pairs of asterisks (src/app/help/help-topics.ts),
// still appears somewhere in the app's templates or code, so an answer can't go on naming a
// button that's been renamed or taken out. It looks for the label's words as written, in any
// .html or .ts under src/app but Help's own topics and the tests. Run by `npm run lint`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'src/app';
const TOPICS = join(ROOT, 'help/help-topics.ts');

function files(dir) {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
            return files(path);
        }
        return /\.(html|ts)$/.test(name) && !name.endsWith('.spec.ts') && path !== TOPICS
            ? [path]
            : [];
    });
}

/** The text as the app shows it: entities and escapes undone, spacing made single. */
const plain = (text) => text.replace(/&#64;/g, '@').replace(/\\'/g, "'").replace(/\s+/g, ' ');

const app = files(ROOT)
    .map((path) => plain(readFileSync(path, 'utf8')))
    .join('\n');
const labels = [
    ...new Set(
        [...readFileSync(TOPICS, 'utf8').matchAll(/\*\*(.+?)\*\*/g)].map((m) => plain(m[1]))
    ),
];
const missing = labels.filter((label) => !app.includes(label));

if (missing.length) {
    console.error(
        `Help: these labels in help-topics.ts aren't in the app any more: ${missing.join(', ')}\n` +
            '      Change the answers that name them.'
    );
    process.exit(1);
}
console.log(`Help: the ${labels.length} labels its answers name are all in the app.`);
