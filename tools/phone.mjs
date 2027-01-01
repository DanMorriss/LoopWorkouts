// The app on a phone, for the tools that film and photograph it (record-app.mjs and
// shoot-sales-page.mjs): what's saved on it to start with, made up for the camera, and getting
// about the app.

const DAY = 24 * 60 * 60 * 1000;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// What's on the phone to start with

/**
 * Kettlebell full body done `weeks` ago, all with one kettlebell: `short` is how many reps
 * short of the workout's three of its exercises were.
 */
function fullBody(weeks, short, weight = 16) {
    const exercises = [
        ['kettlebell-halo', 'Kettlebell halo', 8, 1],
        ['goblet-squat', 'Goblet squat', 10 - short, 3],
        ['kettlebell-swing', 'Kettlebell swing', 15 - short, 3],
        ['kettlebell-press', 'Kettlebell press', 8 - short, 3, 'each side'],
        ['chainsaw-row', 'Chainsaw row', 10, 3, 'each side'],
        ['kettlebell-floor-press', 'Kettlebell floor press', 10, 3, 'each side'],
    ];
    const sets = exercises.flatMap(([id, name, reps, count, eachSide], step) =>
        Array.from({ length: count }, (_, set) =>
            (eachSide ? ['left', 'right'] : [undefined]).map((side) => ({
                round: 0,
                step,
                set,
                ...(side && { side }),
                name,
                reps,
                weight,
                exerciseId: `builtin:${id}`,
            }))
        ).flat()
    );
    const activeSeconds = 31 * 60;
    const startedAt = Date.now() - weeks * 7 * DAY;
    const endedAt = startedAt + activeSeconds * 1000;
    return {
        id: `${startedAt}-builtin:kettlebell-full-body`,
        workoutId: 'builtin:kettlebell-full-body',
        title: 'Kettlebell full body',
        startedAt,
        endedAt,
        updatedAt: endedAt,
        activeSeconds,
        roundsCompleted: 1,
        totalRounds: 1,
        outcome: 'finished',
        sets,
    };
}

/**
 * A phone past the welcome screen, the setup and the tours, with a `bell` kg kettlebell now, and
 * the 16 kg one used in each of the `weeks` before, some of it `short` of the workout's reps.
 */
export function phone({ weeks = 1, bell = 20, short = 0 } = {}) {
    const seen = ['tour', 'tour-create', 'tour-workout', 'tour-plan', 'tip-join', 'tour-exercise'];
    return {
        'data-version': '6',
        welcomed: 'guest',
        'name-asked': 'asked',
        ...Object.fromEntries(seen.map((key) => [key, 'seen'])),
        settings: JSON.stringify({
            theme: 'dark',
            weightUnit: 'kg',
            kettlebellWeight: bell,
        }),
        'history-pending': JSON.stringify(
            Array.from({ length: weeks }, (_, i) => fullBody(i + 1, short))
        ),
    };
}

/** Runs in the page before the app: fills its storage, and adds the clock and the tap ring. */
export function prepare(storage) {
    if (!localStorage.getItem('data-version')) {
        Object.entries(storage).forEach(([key, value]) => localStorage.setItem(key, value));
    }
    const RealDate = Date;
    let ahead = 0;
    window.moveClockOn = (seconds) => (ahead += seconds * 1000);
    window.Date = class extends RealDate {
        constructor(...args) {
            super(...(args.length ? args : [RealDate.now() + ahead]));
        }
        static now() {
            return RealDate.now() + ahead;
        }
    };
    addEventListener(
        'pointerdown',
        ({ clientX, clientY }) => {
            const ring = document.createElement('div');
            Object.assign(ring.style, {
                position: 'fixed',
                left: `${clientX - 32}px`,
                top: `${clientY - 32}px`,
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: 'rgb(255 255 255 / 45%)',
                zIndex: 99999,
                pointerEvents: 'none',
            });
            document.body.append(ring);
            ring.animate(
                [
                    { transform: 'scale(0.6)', opacity: 1 },
                    { transform: 'scale(1.25)', opacity: 0 },
                ],
                { duration: 450, easing: 'ease-out' }
            ).onfinish = () => ring.remove();
        },
        true
    );
}

// Getting about the app

export const main = (page) => page.getByRole('main');
export const done = (page) => main(page).getByRole('button', { name: /^Done\. Next/ });
export const skipRest = (page) =>
    main(page).getByRole('button', { name: 'Skip rest', exact: true });
export const summary = (page) => page.getByRole('dialog', { name: 'Workout finished' });
const moveClockOn = (page, seconds) => page.evaluate((s) => window.moveClockOn(s), seconds);

/** Starts a ready-made workout from Workouts. */
export async function start(page, origin, title) {
    await page.goto(`${origin}/library`);
    // The history's saved as the app loads, and the workout looks for last time in it
    await wait(1000);
    await page.getByRole('button', { name: `Start ${title}`, exact: true }).tap();
    await done(page).waitFor();
}

/** Pressed at once: a tap waits for the button to settle, and Done can be Pause by then. */
const press = (button) => button.evaluate((el) => el.click(), undefined, { timeout: 1000 });

/** Does a set off camera, 45 seconds' worth, or the rest of a rest. */
async function nextStep(page) {
    if (await skipRest(page).isVisible()) {
        await moveClockOn(page, 55);
        await press(skipRest(page));
    } else {
        await moveClockOn(page, 45);
        await press(done(page));
    }
    await wait(60);
}

/** Goes through the workout off camera until `there()`. */
export async function goTo(page, there) {
    for (let steps = 0; steps < 150; steps++) {
        if (await there()) {
            await wait(900);
            return;
        }
        // A button can go as it's pressed, when its step ends
        await nextStep(page).catch(() => undefined);
    }
    throw new Error('The workout never got there');
}

export const onStep = (page, name) => () =>
    main(page).locator('app-workout-face-slide').first().getByText(name).isVisible();
