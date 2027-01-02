// What the sales page takes from the app itself, so it always matches it: the 3D figures, the
// muscles on a body, and the ready-made workouts. Used by build-sales-page.mjs.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** How many of a figure's poses there are to a second. */
const FPS = 30;
/** A round of the workout the page follows (src/sales/session.js). */
const EXAMPLE = [
    { exerciseId: 'builtin:kettlebell-swing', reps: 15, weight: 16 },
    { exerciseId: 'builtin:push-up', reps: 12 },
    { exerciseId: 'builtin:plank', seconds: 40 },
];
/** How many rounds of it the week on the page has: its three, twice. */
const WEEKS_ROUNDS = 6;
/** The sets a week each muscle aims at on the page: Fitness's. */
const AIM = 6;
/** The workout the page says it's then suggested. */
const SUGGESTED = 'Kettlebell push and pull';
/** The exercise it swaps, what there is to do another with, and how many it's offered. */
const SWAPPED = { id: 'builtin:kettlebell-swing', kit: ['none', 'kettlebell'], limit: 3 };
const ROWS = 3;

// The app's code as Node can run it: its imports have no extension, and some are only types
const hooks = registerHooks({
    resolve: (name, context, next) =>
        next(
            name.startsWith('.') && context.parentURL?.endsWith('.ts') ? `${name}.ts` : name,
            context
        ),
    load: (url, context, next) =>
        url.endsWith('.ts')
            ? {
                  format: 'module',
                  shortCircuit: true,
                  source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
                      compilerOptions: { target: 'esnext', module: 'esnext' },
                  }).outputText,
              }
            : next(url, context),
});
const app = (path) => import(new URL(`../src/app/${path}.ts`, import.meta.url));
const { BUILT_IN_EXERCISE_MOTION } = await app('models/built-in-exercise-motion');
const { BUILT_IN_EXERCISES } = await app('models/built-in-exercises');
const { BUILT_IN_WORKOUTS } = await app('models/built-in-workouts');
const { MUSCLE_LABELS } = await app('models/exercise');
const { muscleBalance, setsByMuscle, suggestNextWorkouts } = await app('models/muscle-balance');
const { estimateText, estimateWorkout } = await app('models/workout-estimate');
const { loopLength, poseAt } = await app('models/exercise-motion');
const { closeness, swapSuggestions } = await app(
    'shared/components/swap-exercise-dialog/swap-suggestions'
);
const { BODY_FIGURES } = await app('shared/components/body-map/body-shapes');
hooks.deregister();

const byId = (id) => BUILT_IN_EXERCISES.find((each) => each.id === id);
const exerciseOf = (id) => byId(`builtin:${id}`);
const worked = [...new Set(EXAMPLE.flatMap(({ exerciseId }) => byId(exerciseId).mainMuscles))];

// The week, as the app's Progress page counts it
const weekSets = setsByMuscle(
    [{ sets: Array.from({ length: WEEKS_ROUNDS }, () => EXAMPLE).flat() }],
    byId
);
const balance = muscleBalance(weekSets, AIM);
// What the app would suggest next, to someone with a kettlebell
const doable = BUILT_IN_WORKOUTS.filter(({ title }) => title.startsWith('Kettlebell'));
const [next] = suggestNextWorkouts(doable, weekSets, byId, new Map(), AIM);
if (next.workout.title !== SUGGESTED) {
    throw new Error(`sales-content: the app would suggest "${next.workout.title}"`);
}

const rounded = (_, value) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value);

/**
 * The figures of these built-in exercises, by id, as JSON: each one's movement as a pose for
 * every frame, so the page needn't load them all. `worked` is one standing still, with the
 * example's muscles.
 */
export function figures(ids) {
    const all = ids.map((id) => {
        const still = id === 'worked';
        const motion = BUILT_IN_EXERCISE_MOTION[`builtin:${still ? 'bodyweight-squat' : id}`];
        const exercise = still ? { mainMuscles: worked, supportingMuscles: [] } : exerciseOf(id);
        if (!motion || !exercise) {
            throw new Error(`sales-content: no movement for "${id}"`);
        }
        const count = still ? 1 : Math.round((loopLength(motion) / 1000) * FPS);
        const poses = Array.from({ length: count }, (_, i) => poseAt(motion, (i * 1000) / FPS));
        const { mainMuscles: main, supportingMuscles: supporting } = exercise;
        return [id, { motion, main, supporting, poses }];
    });
    return JSON.stringify(Object.fromEntries(all), rounded);
}

/**
 * A drawing's path to a tenth of a unit, as it's drawn at a third of its size. Each command's
 * numbers are read in turn, as an arc's two flags can run into the number after them.
 */
function tidied(d) {
    return d.replace(/([a-z])([^a-z]*)/gi, (_, command, numbers) => {
        const arc = command.toLowerCase() === 'a';
        const tidy = [];
        let rest = numbers;
        while ((rest = rest.replace(/^[\s,]+/, ''))) {
            const flag = arc && [3, 4].includes(tidy.length % 7);
            const [number] = rest.match(flag ? /^[01]/ : /^[-+]?(\d+\.?\d*|\.\d+)/);
            tidy.push(Math.round(Number(number) * 10) / 10);
            rest = rest.slice(number.length);
        }
        return command + tidy.join(' ').replace(/ -/g, '-');
    });
}

/**
 * The body map's front or back, shaded as the app's Muscles worked this week is: brightest for
 * a muscle that's reached its aim, softer for one short of it.
 */
export function body(side) {
    const { viewBox, outline, shapes } = BODY_FIGURES.male[side];
    const kind = (muscle) => {
        if (muscle === null) {
            return 'other';
        }
        const { sets, status } = balance.find((each) => each.muscle === muscle);
        return status === 'reached' ? 'main' : sets ? 'supporting' : 'idle';
    };
    const drawn = ['other', 'idle', 'supporting', 'main'].map((each) => {
        const paths = shapes.filter(({ muscle }) => kind(muscle) === each);
        const d = paths.flatMap((shape) => shape.paths.map(tidied)).join('');
        return d && `<path class="body__${each}" d="${d}"/>`;
    });
    return `<svg class="body__side" viewBox="${viewBox}" focusable="false">${drawn.join('')}<path class="body__outline" d="${tidied(outline)}"/></svg>`;
}

/** A bar for each muscle's sets this week against its aim, as MuscleBarsComponent has them. */
export function muscleBars() {
    const scale = Math.max(...balance.map(({ sets, aim }) => Math.max(aim * 2, sets)));
    const share = (sets) => `${Math.round((sets / scale) * 1000) / 10}%`;
    return balance
        .map(({ muscle, sets, aim, status }) => {
            const kind = `bars__${status}${aim < AIM ? ' bars__small' : ''}`;
            const line = `bars__aim${sets > aim ? ' bars__aim--covered' : ''}`;
            return `<li class="${kind}"><span>${MUSCLE_LABELS[muscle]}</span><span class="bars__track"><span class="bars__fill" style="width:${share(sets)}"></span><span class="${line}" style="left:${share(aim)}"></span></span><span>${sets}<span class="sr-only"> of ${aim} sets</span></span></li>`;
        })
        .join('');
}

/** What the app offers to do instead of one of the workout's exercises, closest first. */
export function swaps() {
    const { id, kit, limit } = SWAPPED;
    const inWorkout = EXAMPLE.map(({ exerciseId }) => exerciseId);
    const current = byId(id);
    return swapSuggestions(current, 'reps', BUILT_IN_EXERCISES, kit, { inWorkout, limit })
        .map((exercise, i) => {
            const best = i ? '' : ' <b class="swap__best">Best match</b>';
            return `<li data-shows="${exercise.id.replace('builtin:', '')}"><span>${exercise.name}${best}</span> <small>${closeness(current, exercise)}</small></li>`;
        })
        .join('');
}

/** Every ready-made workout, in rows, each with how long it takes. */
export function readyMade() {
    const card = (workout) => {
        const estimate = estimateWorkout(workout, []);
        const time = estimate ? `<small>${estimateText(estimate).text}</small>` : '';
        return `<li>${workout.title.replace(/&/g, '&amp;')}${time}</li>`;
    };
    return Array.from({ length: ROWS }, (_, row) => {
        const cards = BUILT_IN_WORKOUTS.filter((_, i) => i % ROWS === row).map(card);
        return `<ul class="ready__row">${cards.join('')}</ul>`;
    }).join('');
}
