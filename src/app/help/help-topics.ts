import { nativePlatform } from '../shared/native/native-app';

/**
 * The Help page's questions and answers (NAV-7), in sections, most needed first. Each answer
 * is a few short paragraphs, using the app's own words for its buttons and pages, so it can
 * be found by searching for them, with those words between pairs of asterisks, shown in bold
 * (`tools/check-help-labels.mjs` checks each still appears in the app). Words people might
 * search for that the answer doesn't use go in its `keywords`. A topic's `id` is its address on the page
 * (`/help?q=<id>`), which the ? links beside the app's harder parts open; it never changes.
 * Keep these true to what the app does: change one in the same PR as the feature it explains.
 */
/** In the iPhone app, which plays the alarms itself, so they go on with the phone locked (ALM-2). */
const IN_IPHONE_APP = nativePlatform() === 'ios';

export interface HelpTopic {
    id: string;
    question: string;
    /** Its paragraphs, in order. */
    answer: readonly string[];
    /** Where in the app to go to do it, if anywhere. */
    link?: { label: string; url: string };
    /** Other words for it that people search with, e.g. "beep" for no sound. */
    keywords?: readonly string[];
}

export interface HelpSection {
    id: string;
    title: string;
    topics: readonly HelpTopic[];
}

export const HELP_SECTIONS: readonly HelpSection[] = [
    {
        id: 'data',
        title: 'Your data',
        topics: [
            {
                id: 'lose-workouts',
                keywords: ['lost', 'gone', 'disappeared', 'missing', 'save', 'saved', 'phone'],
                question: 'Will I lose my workouts?',
                answer: [
                    "As a guest, everything is saved in this browser, on this device only. Clearing the site's data, using a private window or changing phone loses it.",
                    'To keep it, sign in on the **You** tab, so it syncs to your account, or export a backup from You, under **Backup and import**.',
                ],
                link: { label: 'Go to You', url: '/account' },
            },
            {
                id: 'what-syncs',
                keywords: ['sync', 'synced', 'account', 'devices'],
                question: "What's kept when I'm signed in?",
                answer: [
                    "Your workouts, plan, history, your own exercises and your profile (name, goal, equipment, body and units) are the same on every device you sign in on. So are your notes and body weight, if you agree: they're health data, so it asks.",
                    "Other settings, such as the theme and sound, are a choice for each device. Everything works offline, and catches up when you're back online.",
                ],
            },
            {
                id: 'backup',
                keywords: ['export', 'exported', 'import', 'file', 'transfer', 'new phone'],
                question: 'How do I back up my data, or move it to another device?',
                answer: [
                    'On You, under **Backup and import**, **Export backup** saves everything to one file.',
                    "**Import backup**, on another device or browser, brings it in, merged with what's there, so nothing already there is lost.",
                ],
                link: { label: 'Go to Backup and import', url: '/account/backup' },
            },
            {
                id: 'sign-out',
                keywords: ['log out', 'logout'],
                question: 'What happens when I sign out?',
                answer: [
                    'Signing out syncs first, then removes your workouts, plan and history from this device. Your account keeps them, and signing in again brings them back. This device keeps its settings.',
                    "If something hasn't synced yet, because you're offline say, it warns you before signing out.",
                ],
            },
            {
                id: 'delete-or-clear',
                keywords: ['remove', 'erase', 'reset', 'wipe'],
                question: "What's the difference between Delete account and Clear this device?",
                answer: [
                    '**Delete account** removes your account and everything of yours, on the server and on this device.',
                    "**Clear this device** removes everything from this device only. If you're signed in, your account keeps its copy. Both are on You, under **Sign out or delete**.",
                    "Neither can be undone, so both ask first. Export a backup if you'd like a copy.",
                ],
            },
        ],
    },
    {
        id: 'sound',
        title: 'Sound and the screen',
        topics: [
            {
                id: 'no-sound',
                keywords: [
                    'beep',
                    'beeps',
                    'alarm',
                    'alarms',
                    'quiet',
                    'silent',
                    'mute',
                    'muted',
                    'volume',
                    'hear',
                    'audio',
                ],
                question: 'Why is there no sound?',
                answer: [
                    "Browsers only play sound after you've tapped the page. Any tap turns it on. After a refresh mid-workout, the workout shows **Sound off · tap to turn on** at the top of the ring.",
                    "If it's still quiet, check that **Sound** is on in Settings, and your phone's volume, and that it isn't on silent. If the beeps stop when the phone locks, see Will the alarms play with my phone locked?",
                ],
                link: { label: 'Open Settings', url: '/settings' },
            },
            {
                id: 'iphone-vibration',
                keywords: ['buzz', 'haptic'],
                question: "Why doesn't my iPhone vibrate?",
                answer: [
                    "iPhones don't let websites vibrate, so Settings says this device can't vibrate. The sounds still play.",
                ],
            },
            {
                id: 'locked-phone',
                keywords: [
                    'lock',
                    'sleep',
                    'asleep',
                    'screen off',
                    'background',
                    'stopped',
                    'beeps',
                    'alarm',
                ],
                question: 'Will the alarms play with my phone locked?',
                answer: IN_IPHONE_APP
                    ? [
                          'Yes: in this app the beeps and vibrations keep going with the phone locked, alongside your music.',
                          'The screen is kept on while a workout runs, so you can see the timer. Turn **Keep screen on** off in Settings to let it lock.',
                      ]
                    : [
                          'Not reliably: a locked phone can silence a website, iPhones especially. So while a workout runs, the screen is kept on (**Keep screen on**, in Settings).',
                          'If it does lock, the timer still keeps the right time, and catches up as soon as you come back.',
                      ],
            },
            {
                id: 'sounds',
                keywords: ['beep', 'beeps', 'alarm', 'tone', 'tick', 'ticks', 'countdown'],
                question: 'What do the sounds mean?',
                answer: [
                    'Two short high beeps: a timed or rep step starts. One long low tone: a rest starts. Three rising notes: finished.',
                    "Ticks count down the last 3 seconds of a timed step or rest of 10 seconds or more, and a time limit's last 10, 3, 2 and 1 seconds. Play each sound in Settings, and turn **Countdown beeps** off there if you like.",
                ],
                link: { label: 'Open Settings', url: '/settings' },
            },
        ],
    },
    {
        id: 'planning',
        title: 'Planning your week',
        topics: [
            {
                id: 'ready-made-plans',
                question: "What's a ready-made plan?",
                answer: [
                    'A week of ready-made workouts, the same every week, such as 3-day beginner gym or Fitness, 4 days.',
                    '**Use this plan** puts its ready-made workouts on their days, as they are. Find them on the Plan page (**Plan your week** on Today, with nothing planned), under **Ready-made plans**.',
                ],
                link: { label: 'See the ready-made plans', url: '/ready-made-plans' },
            },
            {
                id: 'replace-plan',
                question: 'What happens to my plan if I use a ready-made one?',
                answer: [
                    "It replaces your plan. Your own workouts stay in Workouts, they're just not on the plan any more.",
                    'Changed your mind? Press **Undo** in the bar at the bottom straight away: your plan comes back.',
                ],
            },
            {
                id: 'plan-added-workouts',
                question: 'Can I change a workout in a ready-made plan?',
                answer: [
                    "A ready-made plan's workouts are ready-made ones. Change their reps, weights and times, or swap an exercise for a similar one, on the workout's page. It's kept for next time.",
                    'To change more, open it on Workouts and press **Make a copy**: the copy is yours, to change as you like.',
                    'Then put your copy on its days on the Plan page, in place of the ready-made one.',
                ],
            },
            {
                id: 'own-plan',
                question: 'How do I plan my own week?',
                answer: [
                    'On Today, press **Edit plan** (or **Plan your week**, under the suggestions, with nothing planned). Press **Add a workout** on a day and pick one; take one off with its ✕.',
                    'The list has your workouts, then the ready-made ones. Need another? Make a new workout, at the top of the list, opens Create; once saved, it goes on that day and you come back to the plan.',
                    'Or plan a workout from Workouts: **Add to plan**, in its options (⋮) or on its page, picks as many days as you like at once.',
                ],
                link: { label: 'Open the plan', url: '/plan' },
            },
            {
                id: 'plan-statuses',
                question: 'What do Done, Missed, Due and From next week mean?',
                answer: [
                    "Done: you did it on its day. Missed: its day went by without it. Due: it's today's, still to do.",
                    "From next week: you planned it after its day had already gone by this week, so it isn't counted until next week.",
                    "Active rest: a workout of only stretches, such as the ready-made plans' Mobility flow. It's there if you fancy it, so it isn't counted, and if its day goes by without it, it says Rested, not Missed.",
                ],
            },
            {
                id: 'starts-next-week',
                question: 'Why does Today say my plan starts next week?',
                answer: [
                    "You set it up after its days had gone by this week, on a Sunday say. Those days count from next week, so they aren't marked as missed.",
                ],
            },
            {
                id: 'different-day',
                question: 'I did a planned workout on a different day. Does it count?',
                answer: [
                    'Only on the day it was planned. It still shows in Progress, but its planned day says Missed.',
                ],
            },
        ],
    },
    {
        id: 'running',
        title: 'Doing a workout',
        topics: [
            {
                id: 'rep-steps',
                keywords: ['next', 'done', 'reps', 'count'],
                question: "Why doesn't a rep step count down?",
                answer: [
                    "A rep step waits for you, however long the set takes. When you've finished, press **Done**: the **Up next** card under the ring (or Space, on a keyboard).",
                ],
            },
            {
                id: 'skip',
                question: 'What does Skip do?',
                answer: [
                    "**Skip**, beside **Pause**, moves on without finishing the step. A skipped set of reps isn't logged; a timed exercise is logged with the time it ran.",
                    'A skipped exercise is kept under **Later**, beside Pause, to pick and do next when you can, and before the workout finishes it asks whether to do any still there.',
                    'With a time limit, the time you save goes to more rounds, and nothing is kept for later.',
                ],
            },
            {
                id: 'change-weight',
                keywords: ['heavier', 'lighter', 'kg', 'lb'],
                question: 'Can I change the weight or reps mid-workout?',
                answer: [
                    'Yes: tap the reps or the weight on the face and turn the wheel. It changes this set, the rest of the workout and the saved workout, so next time starts from there.',
                    "An exercise you haven't done before starts at a light weight, to turn up if it's easy.",
                ],
            },
            {
                id: 'swap-exercise',
                keywords: ['replace', 'busy', 'machine', 'alternative'],
                question: "Someone's on the machine. Can I swap the exercise?",
                answer: [
                    "Open the step's details with the (i) by its name, and press **Swap exercise**. It offers the closest exercises for the same muscles that your equipment allows.",
                    'When you finish, the summary asks whether to use the swap next time. To swap before you start, open the workout and press the arrows beside an exercise.',
                ],
            },
            {
                id: 'leave-running',
                question: 'Can I look at other pages during a workout?',
                answer: [
                    'Yes. Press ⌄ at the top left: the workout keeps going in a bar above the tabs, with its step, time and Pause, and the sounds keep playing. Tap the bar to go back to it.',
                ],
            },
            {
                id: 'end-early',
                keywords: ['stop', 'quit', 'finish', 'early', 'abandon'],
                question: 'How do I end a workout early?',
                answer: [
                    "Press **Pause**, then **End workout** (on a computer, it's there without pausing). Or, on another page, press **⋯** on the bar above the tabs, or swipe it right. You'll see how it went, kept in Progress as stopped. **Back to workout** takes it up again.",
                ],
            },
            {
                id: 'time-limit-score',
                keywords: ['amrap', 'emom', 'score', 'rounds'],
                question: 'How is a time-limit workout scored?',
                answer: [
                    "It's as many rounds as you can before time's up. The score is the full rounds, then the steps done of the last one, e.g. 7 rounds + 3.",
                    'If time runs out mid-set, it asks how many reps you got.',
                ],
            },
        ],
    },
    {
        id: 'workouts',
        title: 'Making workouts',
        topics: [
            {
                id: 'step-kinds',
                keywords: ['exercise', 'interval'],
                question: 'What kinds of steps are there?',
                answer: [
                    'Timed, e.g. 0:30 of jumping jacks; Reps, e.g. 10 squats, with a weight if you like; and Rest.',
                    "Type an exercise's name for a step, or browse for one, to link it to the exercise: you'll see how it's done, the muscles it works, and your progress.",
                ],
                link: { label: 'Make a workout', url: '/setup' },
            },
            {
                id: 'repeat',
                keywords: ['amrap', 'emom', 'loop', 'infinite', 'forever'],
                question: 'What do rounds, ∞ and Time limit do?',
                answer: [
                    'Repeat runs the whole workout 1 to 30 times. ∞ goes round and round until you stop. Time limit fits in as many rounds as you can in a set time, such as 20:00.',
                ],
            },
            {
                id: 'sets-and-supersets',
                keywords: ['superset', 'circuit', 'section', 'warmup'],
                question: 'How do I do sets, supersets and headings?',
                answer: [
                    'Give an exercise **Sets**, with a **Rest** after each set. Its **Join with next** button makes it a superset with the next exercise: done back to back, then a rest, for a number of rounds.',
                    '**Add heading** splits a long workout into parts, such as Warmup.',
                ],
            },
            {
                id: 'copy-workout',
                keywords: ['duplicate', 'clone'],
                question: 'How do I try a change but keep my workout as it is?',
                answer: [
                    '**Make a copy**, in a workout\'s options (⋮) or at the bottom of its details: "Legs day (copy)" is added beside it, and opens in Create to change. The one it\'s a copy of stays as it was.',
                    "It works on ready-made workouts too, whose exercises can't be changed themselves (only their reps and weights).",
                ],
            },
            {
                id: 'ai-import',
                question: 'Can I bring in a plan from a coach, a book or a spreadsheet?',
                answer: [
                    'Yes. On You, under **Backup and import**, press **Bring in a plan**. Copy the prompt it gives you, and paste it into an AI chat with your plan. Copy what it writes, and paste it in step 2. A file it writes goes in with Import backup.',
                ],
                link: { label: 'Go to Backup and import', url: '/account/backup' },
            },
        ],
    },
    {
        id: 'finding',
        title: 'Finding workouts',
        topics: [
            {
                id: 'what-next',
                question: 'How does Today pick what I do next?',
                answer: [
                    "By the muscles you've worked least in the last 7 days, against how many sets a week each aims at (your goal sets that). It picks from your workouts and the ready-made ones your equipment allows, and the best few are swiped between.",
                    "Before you've done anything, it starts with the ready-made workouts for your goal and kit. Once you've trained today, it says so: rest is part of it, and more is there if you want it.",
                    'Rather follow a set week? Press **Plan your week**, under the suggestions.',
                ],
                link: { label: 'Go to Today', url: '/home' },
            },
            {
                id: 'ready-made-workouts',
                question: 'Where can I find workouts to start with?',
                answer: [
                    'On Workouts: the ones with the Ready-made badge, for no equipment, a kettlebell, dumbbells, a gym and other kit, listed A to Z with yours. Start one, plan it or make it a favourite as it is.',
                    'To swap an exercise, open one and press the arrows beside it. To change more, press **Make a copy**, in its options or its details: the copy is yours, and opens in Create. **Ready-made**, at the top of Workouts, shows only those.',
                ],
                link: { label: 'See the ready-made workouts', url: '/library' },
            },
            {
                id: 'only-what-i-have',
                question: 'What does Only what I have do?',
                answer: [
                    'It shows only the exercises, ready-made workouts and plans your equipment allows. Pick your equipment under **My equipment**, which turns it on the first time; those that need nothing always show.',
                    "It's one setting for all three, so set it once.",
                ],
            },
            {
                id: 'workout-steps',
                question: "How do I see what's in a workout without editing it?",
                answer: [
                    "On Workouts, press a workout to open its details. **What's in it**, at the bottom, lists every step and its sets.",
                ],
            },
            {
                id: 'missing-muscles',
                question: 'What are Missing muscle groups?',
                answer: [
                    'At the bottom of the Plan page, under What your plan works: the muscles none of the workouts in your plan work. Those they only work lightly are the Supporting ones on the map above. Tap any muscle to find exercises for it.',
                    'Under them, a ready-made workout that covers the most of them, with Add to a day to plan it.',
                ],
                link: { label: 'Go to the Plan page', url: '/plan' },
            },
        ],
    },
    {
        id: 'progress',
        title: 'Progress',
        topics: [
            {
                id: 'muscle-bars',
                question: 'What do the muscle bars show?',
                answer: [
                    'The sets for each muscle group in the last 7 days. The line across each bar is the sets a week to aim for, set by Sets a week per muscle in You, under Profile: a grey bar is short of it, and a cyan one has reached it.',
                    'Tap a bar, or a muscle on the map, to pick it in both and find exercises for it.',
                ],
                link: { label: 'Go to Progress', url: '/history' },
            },
            {
                id: 'log',
                keywords: ['history', 'past', 'delete', 'note'],
                question: "Where are the workouts I've done?",
                answer: [
                    'On Progress, under **Log**: every workout you finished, or stopped after at least one step, by day, with its sets.',
                    'Each one\'s ⋮ menu adds a note, such as "felt strong", or deletes it, with Undo.',
                ],
                link: { label: 'Go to Progress', url: '/history' },
            },
            {
                id: 'bests',
                keywords: ['pb', 'pr', 'personal best', 'record'],
                question: 'Where can I see my best lifts?',
                answer: [
                    "Each exercise's page, in Exercises, shows your bests, a chart and your recent workouts. New personal bests show on the summary when you finish a workout.",
                ],
                link: { label: 'Go to Exercises', url: '/exercises' },
            },
        ],
    },
    {
        id: 'account',
        title: 'Signing in',
        topics: [
            {
                id: 'need-account',
                question: 'Do I need an account?',
                answer: [
                    'No. Everything works without one, saved on this device. Sign in only if you want your workouts and history on every device you use.',
                ],
            },
            {
                id: 'how-to-sign-in',
                keywords: ['log in', 'login', 'code', 'email', 'google', 'apple'],
                question: 'How do I sign in?',
                answer: [
                    'On You, press **Sign in**, then **Continue with Google** or **Continue with Apple**, or type your email and press **Email me a code**.',
                    "We'll email you a 6-digit code: type it in the app to sign in. There's no link to follow, so you never leave the app.",
                ],
                link: { label: 'Go to Sign in', url: '/account/sync' },
            },
            {
                id: 'apple',
                question: 'Can I sign in with Apple?',
                answer: [
                    'Yes: on You, press **Sign in**, then **Continue with Apple**.',
                    "Apple can hide your email address: then it gives us a private one that forwards to yours, and that's the address your account has.",
                ],
                link: { label: 'Go to Sign in', url: '/account/sync' },
            },
        ],
    },
    {
        id: 'where',
        title: 'Where is…?',
        topics: [
            {
                id: 'where-today',
                question: 'Today',
                answer: [
                    "Where the app opens: what to do next, picked for the muscles you've worked least, or your week, once you've planned one.",
                ],
                link: { label: 'Go to Today', url: '/home' },
            },
            {
                id: 'where-workouts',
                question: 'Workouts',
                answer: [
                    'Your saved workouts: start, change or delete them, make a new one with **New**, or add one from the ready-made workouts.',
                ],
                link: { label: 'Go to Workouts', url: '/library' },
            },
            {
                id: 'where-exercises',
                question: 'Exercises',
                answer: [
                    'Every exercise, by muscle and equipment: how each is done, and your progress with it. Make your own exercises here too.',
                ],
                link: { label: 'Go to Exercises', url: '/exercises' },
            },
            {
                id: 'where-progress',
                question: 'Progress',
                answer: [
                    "How you're getting on, in tabs you tap or swipe between: this week's bests, your time each week, the muscles you've worked, your exercises, and every workout you've done.",
                ],
                link: { label: 'Go to Progress', url: '/history' },
            },
            {
                id: 'where-you',
                question: 'You',
                answer: [
                    'Signing in, your profile (name, sex and goal), your weights and units, backups, Settings and this Help.',
                ],
                link: { label: 'Go to You', url: '/account' },
            },
            {
                id: 'where-plan',
                question: 'The plan',
                answer: [
                    "On Today: press **Edit plan**, or **Plan your week** under the suggestions if nothing's planned yet.",
                ],
                link: { label: 'Open the plan', url: '/plan' },
            },
            {
                id: 'where-settings',
                question: 'Settings',
                answer: [
                    'On You: the theme, which side to start with, sound, countdown beeps, vibration, haptics (in the apps) and keeping the screen on. Your units are under Weights, on You.',
                ],
                link: { label: 'Open Settings', url: '/settings' },
            },
        ],
    },
];

/** Every topic, with its section, in order. */
export function allTopics(): { section: HelpSection; topic: HelpTopic }[] {
    return HELP_SECTIONS.flatMap((section) => section.topics.map((topic) => ({ section, topic })));
}

/** A part of an answer's paragraph: its words, and whether they're a label, shown in bold. */
export interface AnswerPart {
    text: string;
    label: boolean;
}

/** A paragraph cut into its words and the labels in it, which are between pairs of asterisks. */
export function answerParts(paragraph: string): AnswerPart[] {
    return paragraph
        .split('**')
        .map((text, i) => ({ text, label: i % 2 === 1 }))
        .filter((part) => part.text);
}

/** The questions asked most, first on the page and when a search finds nothing. */
export const MOST_ASKED: readonly string[] = [
    'no-sound',
    'locked-phone',
    'lose-workouts',
    'end-early',
];

/** Words that say nothing about what's wanted, left out of a search. */
const FILLER = new Set(
    'a an and are can could did didnt do does doesnt dont for from get how i in is isnt it its me my no not of on or so the there this to was what when where which who why will with wont you your'.split(
        ' '
    )
);

/** A word cut to its stem, so "beeps", "exported" and "planning" find "beep", "export", "plan". */
function stem(word: string): string {
    for (const ending of ['ing', 'ed', 's']) {
        if (word.length > ending.length + 3 && word.endsWith(ending)) {
            const cut = word.slice(0, -ending.length);
            // "planning" and "stopped" double their last letter: "plan", "stop"
            return ending.length > 1 && cut.at(-1) === cut.at(-2) ? cut.slice(0, -1) : cut;
        }
    }
    return word;
}

/** The stems of the words in some text, without filler, apostrophes, stars or punctuation. */
function stems(text: string): string[] {
    return text
        .toLowerCase()
        .replace(/['’*]/g, '')
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word && !FILLER.has(word))
        .map(stem);
}

/**
 * The topics matching a search, best first. Filler words ("why", "the", "didn't") are left out,
 * and words match their other forms ("beeps", "beep") and the start of a longer word ("back"
 * finds "backup"). Only the topics with the most of its words show; of those, a word in the
 * question or keywords counts three times one in the answer, and ties keep the page's order.
 * Empty, or only filler, everything, in order.
 */
export function searchTopics(query: string): { section: HelpSection; topic: HelpTopic }[] {
    const words = [...new Set(stems(query))];
    const topics = allTopics();
    if (words.length === 0) {
        return topics;
    }
    const scored = topics.map((entry, order) => {
        const title = stems([entry.topic.question, ...(entry.topic.keywords ?? [])].join(' '));
        const body = stems(entry.topic.answer.join(' '));
        const has = (list: string[], word: string) => list.some((w) => w.startsWith(word));
        let matched = 0;
        let score = 0;
        for (const word of words) {
            const inTitle = has(title, word);
            const inBody = has(body, word);
            if (inTitle || inBody) {
                matched++;
                score += (inTitle ? 3 : 0) + (inBody ? 1 : 0);
            }
        }
        return { entry, order, matched, score };
    });
    const most = Math.max(...scored.map((topic) => topic.matched));
    if (most === 0) {
        return [];
    }
    return scored
        .filter((topic) => topic.matched === most)
        .sort((a, b) => b.score - a.score || a.order - b.order)
        .map((topic) => topic.entry);
}
