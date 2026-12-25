import { TourName } from './tour.service';

/** A part of a page the tour can light up, found by its `data-tour` attribute. */
export interface TourPart {
    /** The `data-tour` value on it, e.g. "suggestion": the first on the page is lit up. */
    part: string;
    text: string;
    /** That what's shown is an example, on a line of its own under the text. */
    note?: string;
}

/** One stop on a tour: a page, and what's said about it. */
export interface TourStop {
    /** The page it opens, as its tab does, lighting the tab up; none stays on the page it's on. */
    path?: string;
    title: string;
    /** What it may light up, the first found winning; none for a stop that lights up nothing. */
    parts: readonly TourPart[];
    /** What it says when it lights up nothing, or can't find a part. */
    text: string;
    /** 'all' lights up the whole tab bar, rather than the tab for its page. */
    tab?: 'all';
    /** Whether its page shows example workouts in place of an empty history (Progress). */
    sampleHistory?: boolean;
}

/** A tour: its stops, in order, and where focus goes when it ends. */
export interface Tour {
    stops: readonly TourStop[];
    /** The id of what takes focus after Done, on the last stop's page. */
    doneFocus: string;
    /** Done puts focus on the last stop's part instead, when one's lit, e.g. a button to press next. */
    doneOnPart?: true;
    /** The id of what takes focus after Skip tour; none for the page's title. */
    skipFocus?: string;
    /**
     * Done and Skip tour put focus back where it was as the tour opened, e.g. for a tip that
     * shows up as something's being done, which carries on after it.
     */
    returnFocus?: true;
}

/** The tour of the app (NAV-8): each tab's page, and its main part. */
const APP_STOPS: readonly TourStop[] = [
    {
        path: '/home',
        title: 'Today',
        parts: [
            {
                part: 'week',
                text: "Your week: what's planned and what's done. Pick a day to see its workouts, and Edit plan to change them.",
            },
            {
                part: 'suggestion',
                text: "Start here: workouts for the muscles you've worked least this week. Swipe for another, or follow a set week with Plan your week, under them.",
            },
        ],
        text: "What to do today, and how your week's going.",
    },
    {
        path: '/library',
        title: 'Workouts',
        parts: [
            {
                part: 'workout',
                text: 'Tap a card for its details, ▶ to start it, or ♡ to keep it in Favourites. Search and Filters, above, find one to suit you, stretches too.',
            },
        ],
        text: 'Your workouts, and ready-made ones to use as they are.',
    },
    {
        path: '/library',
        title: 'Make your own',
        parts: [
            {
                part: 'new-workout',
                text: 'Tap + New to make your own: its exercises, sets, reps, rests and rounds.',
            },
        ],
        text: 'Make your own workout with + New.',
    },
    {
        path: '/exercises',
        title: 'Exercises',
        parts: [
            {
                part: 'exercise',
                text: 'Tap one for a 3D demo, how to do it and the muscles it works. Filters, above the list, cuts it down to a muscle or the kit you have.',
            },
        ],
        text: "Tap an exercise to see how it's done and the muscles it works.",
    },
    {
        path: '/history',
        title: 'Progress',
        parts: [
            {
                part: 'progress-sample',
                text: "Once you've done a few workouts, this shows the bests you've beaten, your time each week, the muscles you've worked and every workout.",
                note: 'These are examples.',
            },
            {
                part: 'week-bests',
                text: "How you're getting on: the bests you've beaten this week, your time each week, the muscles you've worked, and every workout you've done.",
            },
            {
                part: 'progress-empty',
                text: "Once you've done a workout, your new bests, your weeks, the muscles you've worked and every workout show here.",
            },
        ],
        text: "How you're getting on, and every workout you've done.",
        sampleHistory: true,
    },
    {
        path: '/account',
        title: 'You',
        parts: [
            {
                part: 'sync',
                text: 'Sign in to keep everything safe and on all your devices. Your profile, Settings and Help are here too, and Bring in a plan, for one you already follow.',
            },
            {
                part: 'signed-in',
                text: "You're signed in, so everything's kept with your account. Your profile, Settings and Help are here too, and Bring in a plan, for one you already follow.",
            },
        ],
        text: 'Signing in, your profile, Settings and Help.',
    },
    {
        path: '/home',
        title: 'Finding your way',
        parts: [
            {
                part: 'suggestion-start',
                text: "The tabs take you to each part, wherever you are. Ready? Here's one to start with.",
            },
        ],
        text: 'The tabs take you to each part, wherever you are. Start with a workout.',
        tab: 'all',
    },
];

/**
 * The tour of Create (BLD-17), the first time it opens for a new workout: the parts of its
 * form, top to bottom, with an example workout in it (`SetupExample`), so each has something
 * to show.
 */
const CREATE_STOPS: readonly TourStop[] = [
    {
        title: 'Make a workout',
        parts: [
            {
                part: 'workout-title',
                text: "A quick look at what's here, top to bottom, on an example. First, a name for it.",
            },
        ],
        text: "A quick look at what's here, top to bottom.",
    },
    {
        title: 'Steps',
        parts: [
            {
                part: 'step-header',
                text: 'A workout is steps, done in order. Tap Reps to make one timed or a rest, and drag its handle, or use its ⋮ menu, to move it.',
            },
        ],
        text: 'A workout is steps, done in order: reps, a time or a rest.',
    },
    {
        title: 'Exercises',
        parts: [
            {
                part: 'step-exercise',
                text: 'Type to find an exercise, or make your own. The button beside it lists them all, by muscle and the kit you have.',
            },
        ],
        text: 'Type to find an exercise, or make your own.',
    },
    {
        title: 'Sets',
        parts: [
            {
                part: 'step-sets',
                text: 'How many sets, and the rest after each. Vary each set gives each its own reps and weight, e.g. for a pyramid. Each side does one side, then the other.',
            },
        ],
        text: 'Each step can have sets, with a rest after each.',
    },
    {
        title: 'More steps',
        parts: [
            {
                part: 'add-steps',
                text: '+ Step adds an exercise or a rest, and + Heading a title, e.g. Warmup, to split a long workout into parts.',
            },
        ],
        text: '+ Step adds another step, and + Heading a title, e.g. Warmup.',
    },
    {
        title: 'Supersets',
        parts: [
            {
                part: 'join',
                text: 'To do exercises back to back, then one rest, e.g. bench press then rows here: open the first, and tap Join with next. Join a third for a giant set.',
            },
        ],
        text: 'To do exercises back to back, add the second with + Step, open the first again, and tap Join with next.',
    },
    {
        title: 'Rounds',
        parts: [
            {
                part: 'repeat',
                text: 'Repeat the whole workout a number of rounds, until you stop, or as many rounds as fit in a time limit.',
            },
        ],
        text: 'Repeat the whole workout a number of rounds, or for a time.',
    },
    {
        title: 'Save or start',
        parts: [
            {
                part: 'save',
                text: 'Save keeps a workout in Workouts for another day, and Start workout saves it and starts it now.',
                note: 'That was an example: now make your own.',
            },
        ],
        text: 'Save keeps it in Workouts; Start workout starts it now.',
    },
];

/**
 * The tour of the workout page (RUN-13), on the first workout run on a device, or from Help on
 * a run going, with its clock held till the tour ends: the ring, what's next, rep steps, how
 * it's done and swapping, Pause and Skip, and that it carries on on other pages. A part that
 * isn't there for the step it's on, e.g. the reps on a timed step, is said in words instead.
 */
const WORKOUT_STOPS: readonly TourStop[] = [
    {
        title: 'The workout',
        parts: [
            {
                part: 'stage',
                text: "A quick look round: the clock waits till you're done. The ring is the step you're on, filling as a timed step's time goes.",
            },
        ],
        text: "A quick look round: the clock waits till you're done.",
    },
    {
        title: "What's next",
        parts: [
            {
                part: 'next',
                text: "What comes after this step: tap an exercise here to see how it's done. After a long rest, a timed exercise waits for you to press Start, which Settings can change.",
            },
        ],
        text: "Under the ring is what comes next: tap an exercise there to see how it's done. After a long rest, a timed exercise waits for you to press Start, which Settings can change.",
    },
    {
        title: 'Rep steps',
        parts: [
            {
                part: 'reps',
                text: "On a rep step the clock waits for you. Tap the reps or weight to change them to what you did, then press Done. Next time, they're shown here for you to beat.",
            },
        ],
        text: "On a rep step the clock waits for you. Tap the reps or weight in the ring to change them to what you did, then press Done. Next time, they're shown there for you to beat.",
    },
    {
        title: "How it's done",
        parts: [
            {
                part: 'info',
                text: "Tap the exercise's name to see how it's done. Swap exercise there finds another for the same muscles, e.g. if the machine's taken.",
            },
        ],
        text: "On an exercise, tapping its name shows how it's done, with Swap exercise if, say, the machine's taken.",
    },
    {
        title: 'Pause and skip',
        parts: [
            {
                part: 'controls',
                text: 'Pause stops the clock, with End workout there to finish early. Skip moves on to the next step, and keeps an exercise under Later, beside Pause, to do once you can.',
            },
        ],
        text: 'Pause stops the clock. Skip moves on, and keeps an exercise under Later, to do once you can.',
    },
    {
        title: 'Off you go',
        parts: [],
        text: 'The workout carries on if you look at another page, with a bar at the bottom to come back. Press Done to carry on.',
    },
];

/** The reps on a practice run, with an example last time under them. */
const EXAMPLE_LAST_TIME: TourPart = {
    part: 'reps-example',
    text: 'On a rep step the clock waits for you. Tap the reps or weight to change them to what you did, then press Done. Under them is what you did last time, to beat.',
    note: "This one's an example.",
};

/**
 * The same tour on a practice run of Bodyweight basics, started from Help with no workout
 * going: its first and last stops say so, and Done goes back to Help. With nothing done
 * before, its rep step shows an example last time.
 */
const WORKOUT_PRACTICE_STOPS: readonly TourStop[] = [
    {
        title: 'A practice run',
        parts: [
            {
                part: 'stage',
                text: "Bodyweight basics, just for the tour: the clock waits, and nothing's logged. The ring is the step you're on, filling as a timed step's time goes.",
            },
        ],
        text: "Bodyweight basics, just for the tour: the clock waits, and nothing's logged.",
    },
    ...WORKOUT_STOPS.slice(1, -1).map((stop) =>
        stop.title === 'Rep steps' ? { ...stop, parts: [EXAMPLE_LAST_TIME, ...stop.parts] } : stop
    ),
    {
        title: 'End of the practice',
        parts: [],
        text: 'A workout carries on if you look at another page, with a bar at the bottom to come back. Done ends this practice run and goes back to Help.',
    },
];

/**
 * The tour of the Plan page (PLN-8), on its first visit: the week, where each planned workout
 * is this week, the ready-made plans, and what the plan works and misses, at the bottom. With
 * nothing planned, the page shows an example week (`ShownPlan`).
 */
const PLAN_STOPS: readonly TourStop[] = [
    {
        title: 'Your week',
        parts: [
            // With nothing planned, an example week
            {
                part: 'plan-today-sample',
                text: "Your week, the same every week, as Today shows it. Pick a day to see what's on it, add a workout, yours or ready-made, or swap it with another day.",
                note: "This one's an example.",
            },
            {
                part: 'plan-today',
                text: "Your week, the same every week, as Today shows it. Pick a day to see what's on it, add a workout, yours or ready-made, or swap it with another day.",
            },
        ],
        text: 'Your week, the same every week. Pick a day, and Add a workout to plan one.',
    },
    {
        title: 'This week',
        parts: [
            {
                part: 'plan-workout',
                text: "Each workout says how it's going this week: Done, Missed if its day went by, or Due if it's today's. Drag its handle onto another day to move it, or press × to take it off. Tap its name for more, e.g. Do it today instead, for one you missed.",
            },
        ],
        text: "Once a workout's planned, it says how it's going this week: Done, Missed if its day went by, or Due if it's today's. From next week means it was planned after its day had gone.",
    },
    {
        title: 'Two ways to plan',
        parts: [
            {
                part: 'plan-ready-made',
                text: 'Or start from a ready-made week for your goal and kit, which sets up its workouts and plan in one go.',
            },
        ],
        text: 'Or start from a ready-made week for your goal and kit.',
    },
    {
        title: 'What your plan works',
        parts: [
            {
                part: 'plan-works-sample',
                text: 'The muscles your plan works, and under it, any it misses, with a workout to plan for them.',
                note: 'That was an example week: now plan your own, or start from a ready-made one.',
            },
            {
                part: 'plan-works',
                text: 'The muscles your plan works. Under it, any it misses, with a ready-made workout to plan for them. Pick a muscle to find exercises for it.',
            },
        ],
        text: 'Once workouts are planned, the bottom of the page shows the muscles they work, and any they miss, with a ready-made workout to plan for them.',
    },
];

/**
 * A tip, the first time a Join with next shows in Create (BLD-12), as a second step's added:
 * the tour of Create showed it on an example, and this is where it is on the user's own.
 */
const JOIN_STOPS: readonly TourStop[] = [
    {
        title: 'Supersets',
        parts: [
            {
                part: 'join',
                text: 'Join with next makes this step and the next a superset: done back to back, then one rest. Join a third for a giant set.',
            },
        ],
        text: 'Join with next, under a step, makes it and the next a superset: done back to back, then one rest.',
    },
];

/**
 * The tour of an exercise's page, the first one opened: what can be done with it, top to
 * bottom. An exercise of your own has no demo, so the first stop says it in words.
 */
const EXERCISE_STOPS: readonly TourStop[] = [
    {
        title: 'How to do it',
        parts: [
            {
                part: 'exercise-demo',
                text: 'The figure shows the move. Drag it sideways to turn it round, or press Turn, to see it from any side.',
            },
        ],
        text: 'A built-in exercise shows how it’s done: a figure you can turn round with a finger, then the steps and tips.',
    },
    {
        title: 'Add to workout',
        parts: [
            {
                part: 'exercise-add',
                text: 'Put it at the end of one of your workouts, or start a new one with it, with 3 sets to change before you save.',
            },
        ],
        text: 'Add to workout puts it at the end of one of your workouts, or starts a new one with it.',
    },
    {
        title: 'Your note',
        parts: [
            {
                part: 'exercise-note',
                text: 'Keep a note of your own on it, e.g. a machine setting or a cue. It shows here, and under the ring as you do it.',
            },
        ],
        text: 'Keep a note of your own on an exercise, e.g. a machine setting. It shows here, and under the ring as you do it.',
    },
    {
        title: 'Muscles and progress',
        parts: [
            {
                part: 'page-tabs',
                text: 'Tap a tab, or swipe: Muscles shows what it works. Once you’ve done it, Progress has your bests and a chart, and your last time shows under its name.',
            },
        ],
        text: 'Muscles shows what it works. Once you’ve done it, Progress has your bests and a chart, and your last time shows under its name.',
    },
];

export const TOURS: Record<TourName, Tour> = {
    // Done goes back to Today, its last stop
    app: { stops: APP_STOPS, doneFocus: 'home-title', doneOnPart: true },
    create: { stops: CREATE_STOPS, doneFocus: 'title', skipFocus: 'title' },
    // Back to what was being done as it showed, e.g. the new step's name
    join: { stops: JOIN_STOPS, doneFocus: 'title', skipFocus: 'title', returnFocus: true },
    // Pause, ready for the clock that starts as it ends
    workout: { stops: WORKOUT_STOPS, doneFocus: 'workout-pause', skipFocus: 'workout-pause' },
    // Back on Help, which the page puts focus on once it's there (`tourWorkoutPage()`)
    'workout-practice': {
        stops: WORKOUT_PRACTICE_STOPS,
        doneFocus: 'help-tour-workout',
        skipFocus: 'help-tour-workout',
    },
    plan: { stops: PLAN_STOPS, doneFocus: 'plan-title', skipFocus: 'plan-title' },
    // Back to the top: the exercise's name
    exercise: {
        stops: EXERCISE_STOPS,
        doneFocus: 'exercise-page-title',
        skipFocus: 'exercise-page-title',
    },
};
