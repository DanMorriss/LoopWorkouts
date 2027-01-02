# Sales page

The page at loopworkouts.com for people new to Loop Workouts: what it is, a set to try, and the way in. Until launch day it offers the free beta; the price and the trial go on it then (see [charging](../charging.md)).

## Stories

- **SAL-1** As someone who's followed a link, I want to see what Loop Workouts is and what it costs, so I can decide to try it.
- **SAL-2** As someone deciding, I want to try a set on the page, so I see how it works before starting.
- **SAL-3** As someone already using it, I want loopworkouts.com to open my app, not a page selling it to me.
- **SAL-4** As someone deciding, I want to go through a workout and what comes after it, so I see what the app does for me before, during and after one.

## Rules

- **Who sees it:** anyone at `/` who isn't using the app on that device. These go straight on, before anything draws: someone welcomed, signed in or with workouts of their own, to Today; the installed app, to Today; the old address (`loop-workouts.vercel.app`), to the app, which moves them; and a sign-in that's come back to `/`, to You. After signing out it shows again, with **Open the app** at the top.
- **`/?about`** shows it to anyone, for Dan to look at and for links from people who use the app.
- **Start free** opens `/home`, so a new device is welcomed and set up as usual (NAV-3, NAV-4). Coming back from the welcome screen shows the page again, as nothing's been chosen yet.
- **The set to try:** kettlebell swings, 15 at 16 kg, which wait for Done; 5 seconds' rest; an 8-second plank; then "New best", up from 14 reps. One button all the way (Done, Skip rest, Skip, Try it again), which keeps focus, and a line under it saying what's happening, read out as it changes. With reduced motion the ring steps each second rather than sweeping. Without JavaScript it's a picture of the first step.
- **The order:** the set to try; a workout, step by step; swapping an exercise; beating it next time; the cool-down; the week; the ready-made workouts, and building or bringing your own; why Dan made it; the questions; and **Start free**. Each part shows the piece of the app that does it, rather than a whole screen.
- **The scroll runs it,** both ways: parts hold still while things come through them from the sides and from far off, and each takes the last one's place. That needs scroll timelines, motion allowed and a screen at least 34rem tall. Anyone else has the plain page: the same content down the page, each part coming in once as it's reached, or simply there with reduced motion or no JavaScript.
- **The workout (SAL-4)** is one of each kind: kettlebell swings (15 at 16 kg), 30 seconds' rest, push-ups (12, no kit) and a 40-second plank. The app's own 3D figure does each beside its ring, turning as it's scrolled. **Done** (Skip rest, Skip) scrolls on to the next, and **Pause** stops the figure. The plain page lists the same four steps, and a screen reader is given the list too.
- **Swapping an exercise:** the figure does the swing, turning once, then each of the three the app offers first in its place to someone with a kettlebell (RUN-11), as its row comes in, seen from behind so the same muscles show lit. Each row says how close it is, as the app does.
- **Beat it next time:** last time's reps, today's and what to try next turn round like the app's wheels, as a chart draws up to them.
- **The cool-down** is what the app puts together after that workout. The figure turns once to show what was worked, then does each stretch. Only the scroll moves it, so there's nothing to pause.
- **The week:** the body's front and back, as Muscles worked this week shades them, beside the week's new bests, under "See what you've worked this week"; then the figures part to leave the app's Sets per muscle bars, the heading turns to "See what you've missed this week", and the workout it suggests next comes in. Nothing else marks the missed muscles (Dan's choice, 2027-01-02). The plain page shows both, under "See what you've worked and missed this week". They're for two goes at the workout above, with an aim of 6 sets (Fitness). Small phones leave out the four smallest muscles.
- **It can't drift from the app:** the figures, the body, the bars, the swaps and the ready-made workouts with their times are made from the app's own data as the page is built (`tools/sales-content.mjs`), and the build fails if the app would suggest another workout. The words are typed, so change them by hand: the muscles named, the stretches and how long they take (`routineStretches()`), and the steps, in both `session.js` and the list.
- **Start free** is at the top, after the ready-made workouts and at the foot.
- **Two cards tilt** (the reps to beat, and the workout suggested next) where the mouse points, and go flat again after. On the plain page on a phone they tilt with the scroll instead: back as they come up the screen, flat in the middle and forward as they leave. It isn't the phone's own movement, as an iPhone asks permission for that. Not with reduced motion.
- **Example numbers are believable:** the same bell, up a rep on some exercises, as the app suggests (one more rep first, a heavier bell at 20). The set to try, the workout and what follows it agree.
- **Why I made it** is Dan's own story, in their words, as in [marketing posts](../marketing-posts.md).
- **Testimonials** go after Why I made it, once there are some with permission to use them ([marketing](../marketing.md#collecting-testimonials)).
- **What it says** follows "What's true to say" in [marketing](../marketing.md): free while in beta, a paid version planned, and no price or date. Example numbers are said to be examples. The counts (over 40 ready-made workouts, 142 exercises) are typed in the page, so change them as they grow.
- **Always dark,** as the app opens.

## Acceptance criteria

- Given a device that's new to the app, when I open `/`, then I see the page, and Start free opens the welcome screen.
- Given I've used the app here, when I open `/`, then Today opens, and `/?about` shows the page.
- Given I tap Done on the set, then the rest counts down by itself to the plank, and that to the new best.
- Given I scroll down, then each part comes in, and scrolled back it goes out the same way; with reduced motion, it's all there already.
- Given the workout, when I press Done, then the page scrolls on to the next step, and its figure changes with it.
- Given I've scrolled to the end of the week, then the bars have taken the figures' place, the heading says "missed" rather than "worked", and a workout for Biceps, Traps and Upper back is suggested.
- Given a browser without scroll timelines, then everything on the page is still there to read.
- Given a mouse over a card that tilts, then it tilts, and goes flat when the mouse leaves.
- Given the figure is moving in the workout, when I press Pause, then it stops.
- Given a phone of 320px or wider, then nothing is wider than the screen, and it passes axe.

## Platform notes

- **Web:** plain HTML in `src/sales/`, with its styles and script put into the one file by `tools/build-sales-page.mjs` (`npm run build:site`), which also renames the app's page to `app.html`. `vercel.json` serves that for every other address without a file extension; a missing script or picture gets the sales page rather than a 404, as Vercel adds a rule of its own on finding Angular in `package.json` (seen live, 2026-12-28). Browsers won't run or draw it, so nothing comes of it. `e2e/serve.mts` does the same, but with a 404. On a device that's opened the app, the service worker answers for both pages (NAV-10). `ng serve` doesn't have the page: to see it, run `npm run build:site`, then `node e2e/serve.mts 4400`, and open `/?about`.
- **Its 3D figures** are drawn by the app's own worker (`figure.worker.ts`), from poses worked out as the page is built (`/sales/figures.json`), and fetched only as they're getting near. A browser that can't draw them has everything else. The scripts are `sales.js` (the set to try, what comes in, the tilt), `figures.js` (the drawing), `session.js` and `figure-lists.js` (the swaps and the cool-down, whose rows name their exercise in `data-shows`); the scenes' styles are `_scenes.scss`.
- **Scroll timelines** are in Chrome from version 115, Safari from 26 and Firefox from 159. Older ones have the plain page.
- **Visits and speed** are counted as the app's are, only at loopworkouts.com.
- **Search engines** are given `https://www.loopworkouts.com/` as its address, where loopworkouts.com redirects.
- **The installed web app** starts at `/home` (`manifest.webmanifest`), with its `id` kept as `/`, what it was before, so phones that have it don't take it for another app.
- **Native apps:** not in them. They're built with `npm run build`, and open on Today.
