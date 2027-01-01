# Loop Workouts

[![CI](https://github.com/DanMorriss/LoopWorkouts/actions/workflows/ci.yml/badge.svg)](https://github.com/DanMorriss/LoopWorkouts/actions/workflows/ci.yml)

Loop Workouts is a workout app built around an interval timer (it was called LoopTimer until October 2026). You build a round from work and rest steps, choose how many rounds (or until stopped), save it to your workouts, and run it whenever you need it.

**Try it:** https://loopworkouts.com

Built with Angular 22 (standalone components, signals and Signal Forms), the Angular CDK and Tailwind CSS, with Supabase (in Europe) for accounts and sync. The server side is in `supabase/migrations/`.

## What it does today

- **Create a workout** from a list of timed, rest and rep steps in any order (up to 20), each optionally named, e.g. "Squats". Timed and rest steps are up to 99:59; a rep step is a count instead, up to 100, e.g. "20 push-ups", with an optional weight, e.g. "10 squats @ 60 kg". Add steps, drag them into order (or use the up and down buttons), or delete them. Then pick 1–30 rounds or ∞ (until stopped). Times are picked on iPhone-style wheels: swipe, scroll or drag a wheel, click a number, or type one, and the one in the middle is selected. Give it a title, or leave it untitled. For ∞, scroll the rounds wheel past 30, or flip the ∞ switch beside it: the dot races round the loop and the wheel spins to ∞. Turning the switch off spins back to the rounds you had. Or pick **Time limit** instead of rounds, e.g. 20:00, for as many rounds as you can before time's up. An exercise step's name box finds exercises as you type, and the button beside it browses them all, by muscle and your equipment, without leaving the workout. Its **Swap** offers others for the same muscles that your equipment allows, at the weight you did them at last time.
- **Run it.** A ring fills as each phase goes by. Timed steps fill clockwise in pink, rest fills anticlockwise in blue, and the time is on a ball of glass in the phase colour, its edge pulsing in time with the Up next card in a step's last seconds. Each kind of step has its own look: the ring's fill has rounded ends, timed steps' last 3 seconds pop; rest settles in gently, breathes, and shows what's after it; a rep step's count is the big thing on the face. The face shows the step's kind as an icon and its name, fitted to the circle however long it is, an exercise's name a button that opens how it's done over the workout; underneath, what's up next, in a card with an (i) for the next exercise's details. Each step rolls into the face as if on a drum, like the number wheels, and a new round turns in from the right. The page shows "round 2 of 5" with a dot for each round, the time left of a workout of timed steps, a strip of the round's steps in their colours, and "Last round!" for the final round of a workout of more than one. With a time limit it shows "round 3" counting up and the time left, ticks for the last 10 seconds, and stops when time's up with your score, e.g. "7 rounds + 3", asking how many reps you got of a set it cut short. The workout's title takes the place of the Loop Workouts name at the top, leaving more room for the ring; on a wide window, the ring is on the left with the rest beside it. Rest at the end of the last round is skipped. A rep step has no countdown: the ring turns violet and the face shows the reps, and the workout waits, however long it takes, until you press Done, the big button under the ring in Pause's place (or Space), with Pause beside it. The next step then starts from its full time, and the time spent on reps still counts in the history. Skip, beside Pause, moves on from any step the same way without logging it as done: a skipped set of reps isn't logged, and a timed exercise is logged with only the time it ran; with a time limit, the time saved goes to more rounds. The reps and weight on the face are wheels: tap one to change it mid-workout, e.g. going up a weight, for this set, the rest of the workout and next time. Someone on the machine? Swap exercise, in the step's details, offers the closest exercises for the same muscles that your equipment allows (or search for one), for the rest of the workout, at its weight last time; the summary asks whether to use it next time.
- **Hear each phase start.** Two short high beeps for timed steps, a long low tone for rest, and three rising notes at the finish, with matching vibrations on phones that support them (not iPhones). The beeps are scheduled ahead on the audio clock, so they stay on time in a background tab. They keep going on any page of the app, not just the workout, and by default the screen is kept on during a workout (Screen Wake Lock) so the phone doesn't lock and silence them. Browsers only allow sound after a tap, so after a refresh the workout page shows "Sound off · tap to turn on" on the ring.
- **Pause, resume or stop** while it runs, or press Space to pause and resume (a "Space" key under Pause shows this on computers). Pausing freezes the countdown and the ring where they are; stopping (End workout, or swiping the bar along the bottom to the right) shows how it went, and Done then opens it in the history.
- **Keep accurate time.** The countdown is worked out from the clock, not by counting ticks. It stays correct if the tab is in the background or the phone is locked, and catches up as soon as you come back. Refreshing the page carries on where you were, paused or not.
- **Open on Today**: your week at a glance (each day's workouts in their colours, done, missed or still to do, with what's on the day you tap under it, today's to start, and Edit plan, whose page also shows the muscle groups your plan leaves out and a ready-made workout to fill them), a workout to fancy on a day with nothing planned (one that leaves the next planned workout's muscles fresh), and, with nothing planned, the suggested next workouts to swipe through; after training, stretches for what it worked; then the muscles worked in the last 7 days on the body map, once something's been done in them. New, it offers the ready-made weeks your equipment allows, to swipe through, and six **ready-made plans** set up your week in one tap with ready-made workouts, with Undo.
- **Help**, on You: questions and answers in sections, from your data and sound to planning, with a search.
- **Get anywhere from the tab bar** along the bottom, each tab named for what you come to it for: **Today** (where the app opens: what to do now), **Workouts** (what you can run), **Exercises** (how to do each one), **Progress** (whether you're improving) and **You** (sync, profile, your data and Settings). A workout that's going shows in a bar above the tabs, with its step, time and Pause, like a music app's mini player; tap it to go back to the workout, or ⌄ on the workout to leave it running.
- **Settings**: a dark, light or match-system theme, which fades from one to the other as you switch; show weights in kg or lb; turn sound, vibration, countdown beeps or keeping the screen on off; play each alarm sound to hear what it is; export and import a backup; and copy a prompt that has an AI turn a plan from a coach, a book or a spreadsheet into workouts to import. Saved in the browser, like workouts. Under About, an email address for feedback, and the privacy notice and terms of use.
- **Progress**, in tabs you tap or swipe between: this week's new bests, the time you spend each week, the muscles worked, the exercises done, and the log of every finished workout, and any stopped after at least one step (including one ended by starting another workout, or by closing the tab: it's logged as stopped then, and updated if a refresh carries it on), grouped by day with its start time, time spent (not counting pauses) and rounds, plus a total for the last seven days. Each entry lists the sets of its rep steps, e.g. "Squats: 10, 10, 8 @ 60 kg". Each entry's ⋮ menu adds, edits or removes a short note (e.g. "felt strong"), or deletes it, with Undo. When a workout finishes, its summary shows the muscles it worked, a few stretches made for them (Start stretches runs them there and then), what to step up next time (more weight, or another rep with no weight, where every set got its reps, each with Apply to put it on the saved workout) and the suggested next workout, and its Done opens it in the log. Saved in the browser.
- **Save and reuse workouts** on Workouts: yours and your favourites first, the last done at the top, then the ready-made ones: start, edit or delete any of yours, search them by name or exercise, mark favourites with a heart and filter by them, home or gym, how long they take, push or pull, the muscles worked or the equipment you have, and see a workout's details (the muscles it works and its history). Workouts are saved in the browser (`localStorage`), so they stay on that device.
- **Start from a ready-made workout**: thirty-nine, listed with yours on Workouts with a Ready-made badge (no equipment, kettlebell, dumbbells, gym, other kit such as a pull-up bar, a step or resistance bands, and mobility). Start, plan or favourite one as it is, and it keeps your reps and weights for next time; **Make a copy** to change its exercises, which opens the copy in Create.
- **Sync, if you sign in.** An account is optional: the first time, the app asks whether to sign in or carry on as a guest. Sign in from the You tab with Google, or a link or code sent to your email, and your workouts, history and exercises are the same on every device you sign in on. Everything is saved on the device first, so the app works offline and catches up when it's back online; your profile (name, goal, equipment, body and units, asked once as you start) syncs too, and other settings stay a choice for each device. Sign out (which removes the account's data from the device, after syncing it), delete the account, or clear this device there too.
- **Accessible:**
    - Everything works with a keyboard, and Space pauses and resumes the workout.
    - Screen readers hear "Timed, round 1 of 3", "Rest" and "Finished" as each phase starts, and "Paused" when paused.
    - Looping animations stop when the system's reduced-motion setting is on.
    - Every page passes automated axe checks (WCAG 2.1 AA) in both themes, and every text and control colour is checked for contrast against the surfaces it sits on.

## Running it locally

You'll need **Node 24** (see `.nvmrc`) and npm.

```bash
nvm use        # switches to Node 24, if you use nvm
npm ci         # install dependencies
npx playwright install chromium   # one-off: the browser the tests run in
npm start      # dev server at http://localhost:4200, reloads as you edit
```

Other commands:

| Command                                   | What it does                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run build`                           | Production build of the app into `dist/loop-workouts`                           |
| `npm run build:site`                      | The same, with the sales page at `/` and the service worker: what Vercel serves |
| `npm test`                                | Unit tests with Vitest in headless Chromium, re-running as you edit             |
| `npx ng test --watch=false`               | Run the tests once (what CI runs)                                               |
| `npm run format:check` / `npm run format` | Check or apply Prettier formatting                                              |
| `npm run lint`                            | Check that no component is over 300 lines of code                               |
| `npm run unused`                          | Check for exports and dependencies the app doesn't use                          |
| `npm run e2e` / `npm run e2e:ui`          | End-to-end tests with Playwright on the production build                        |
| `npm run e2e:p1`                          | Just the P1 end-to-end tests (`--grep @p1`)                                     |

## Tests

Every pull request runs the format, component size and unused code checks, these tests, the end-to-end tests and the production build (which fails over its size budgets) in GitHub Actions (`.github/workflows/ci.yml`).

The end-to-end tests (`e2e/`, see [its README](e2e/README.md)) drive the production build with Playwright at phone and desktop sizes, each from a clean device and with no request leaving the app's own server. They're the regression pack in [docs/regression-tests.md](docs/regression-tests.md), one spec per area, each test titled with its id and tagged with its priority.

There are around 1,260 unit tests, run with [Vitest](https://vitest.dev) in browser mode: a real headless Chromium via Playwright, so layout and colour contrast are checked as a browser renders them. Workout tests use Vitest's fake clock (`vi.useFakeTimers()`). As well as the usual component and service tests, they include:

- **Workout logic** (`src/app/models/workout-state.ts`): phase changes on exact seconds, no rest after the last round, zero rest skipped, and catching up after delayed ticks.
- **Sync** (`src/app/sync/`): fetching, merging and sending against a fake server that keeps records as the database does, and clocks that are off.
- **Accessibility** (`src/app/a11y.spec.ts`): renders the whole app and runs [axe-core](https://github.com/dequelabs/axe-core) over every page and state, including the delete dialog and the workout mid-workout. Any WCAG 2.1 A/AA or best-practice violation fails the test.

## Project layout

```
src/app/
  home/                Today, where the app opens: getting started, the week's plan, today's planned workouts and the suggested next workout
  nav/                 The bar at the top of a page, the workout page's header, and the bars along
                       the bottom: tabs, the workout's bar, Undo
  history/             Progress's tabs: bests, time, muscles, exercises, and the log of past workouts
  exercises/           The exercises list, and each exercise's page: bests, chart and sessions
  account/             The You tab: signing in, profile (sex, weight units), your data (backups), About, and the way into Settings
  sync/                Sync with the account (loaded only once signed in), and its status
  legal/               The privacy notice and terms of use
  settings/            Theme, sound and vibration, alarm previews (slides in over You)
  help/                Help: the questions and answers, and their search (slides in over You)
  workout-setup/       Create or edit a workout (Signal Forms)
  workout-library/     The Workouts tab: saved workouts, and the ready-made ones
    workout-card/      One workout: tap for its details, play to start, swipe to delete, hold to drag (or let go for options)
    workout-details/   A workout's muscles and history, its own page, from its options
  workout/             The running workout: ring, countdown, announcements
    fit-name.ts        Fits a step's name to the face: wraps, then shrinks only as far as it must
    step-strip/        The round's steps as a strip in their kinds' colours
  models/              Pure logic and data, with no Angular in it
    workout-state.ts   Works out phase, time left and round from elapsed time
    alarm-schedule.ts  When each alarm is due
  shared/
    state/workout-store.service.ts  Saved workouts and the active workout
    state/settings-store.service.ts Saved settings
    state/history-store.service.ts  Saved workout history
    state/sync-clock.service.ts     Dates changes, by the server's clock once sync has heard it
    backup/backup.service.ts        Export and import, and the merge sync uses too
    theme/theme.service.ts          Applies the theme (colour tokens are in src/styles/_tokens.scss)
    alarms/alarm.service.ts         Plays alarms on the audio clock, and vibrates
    components/wheel-picker/        iPhone-style number wheel (a Signal Forms control)
    components/infinity-switch/     The ∞ (until stopped) switch in setup
    components/toggle-switch/       On/off switch used in settings
    undo/undo.service.ts            Undo after a delete, and notices, shown in the Undo bar (nav/undo-bar/)
    reduced-motion.ts               Follows the system reduced-motion setting
    spring.ts, gesture.ts           Springs (as CSS easings, or frame by frame), and flick projection, rubber-banding and speed for drags
    layout-change.ts                Slides a list's items to their new places when one is deleted, put back, opened or closed
    dialog-origin.ts                Grows a dialog out of the button that opened it
  a11y.spec.ts       axe checks across the whole app
src/styles/
  _buttons.scss      The shared buttons: .btn-main, .btn-pill, .btn-icon, .btn-add
  _forms.scss        Labelled form fields (.picker-field, .picker-row)
  _interaction.scss  Hover and press feedback, and 44px hit areas for small controls
  _type.scss         The two faces, display tracking by size, and small-text tracking
  _dialog.scss, _menu.scss  How dialogs and menus arrive and leave
supabase/migrations/ The server side, a migration for each change: the records table, the sync and delete-account functions, consent to keeping notes, each account's usage, and memberships, their codes and those paid for
supabase/functions/  Paying on the website: asking Stripe, hearing from it, and the emails (docs/payments.md)
```

## Roadmap

Loop Workouts is becoming a workout helper that shows you how you're improving: see [docs/direction.md](docs/direction.md). Done so far: exercises with a body map, last time and personal bests in the workout, progress pages, sync, a suggested next weight, a workout summary with the muscles worked, what to step up next time and the workout to do next, and gym plans as they're written: sets with a rest between them, exercises done each side, sets with their own reps and weight, supersets and giant sets, and headings. Since then: adding an exercise to a workout from its page, a weekly plan with what's due today on Home, and signing in with Google. Each built-in exercise shows an animated demo of how it's done, in 3D, which can be turned round. Then ten ready-made workouts, countdown beeps in a step's last seconds, swapping an exercise for one that works the same muscles, mid-workout or in Create, saving a workout without starting it, and browsing the exercises for a step in Create. Then the tabs were regrouped by what each is for: Today (with the week's plan), Workouts, Exercises, Progress and You, a second batch of eight ready-made workouts came in, and ready-made weekly plans, which now have two mobility days each, with stretches to go with them, and a band workout. Still to come:

1. **Sign in with Apple**, once there's an Apple Developer account.

Also planned: proper alarm sounds, choosing the sound for each step, and alarms on a locked phone.

Work on these, plus design and technical follow-ups, is tracked in [TODO.md](TODO.md).

## User stories

Every feature's stories, exact rules and acceptance criteria are in [docs/features](docs/features/README.md), what the app must do wherever it runs: the web, and the iPhone and Android apps, which are this app in a native shell ([docs/native-apps.md](docs/native-apps.md)). A change in behaviour updates its file there in the same PR.

These were the original five:

|     | Story                                                                                                                                                                     | Status                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | As a user I want to be able to create an alarm telling me when to start and end an 'x' second exercise with a 'y' second break that repeats 'z' times.                    | ✅ Done                                                                                                                                             |
| 2   | As a user I want to be able to create an alarm telling me when to start and end an 'x' second exercise with a 'y' second break that repeats until I turn it off manually. | ✅ Done (∞ rounds, and the Stop button)                                                                                                             |
| 3   | As a user I want to be able to set different notifications for each different interval of time so I know when I am entering a different period of time.                   | Partly: each step can be named, and work and rest have their own colour, sound and vibration; choosing a sound per step is planned                  |
| 4   | As a user I want the timers to continue if my phone screen locks so I can work out with my phone in my pocket.                                                            | Partly: the screen is kept on during a workout so it doesn't lock, and the countdown keeps correct time if it does; alerts while locked are planned |
| 5   | As a user I want to be able to see the alarms I have created in the past so I can reuse them.                                                                             | ✅ Done (the library)                                                                                                                               |

<details>
<summary>Original design notes (wireframes)</summary>

These are the screens from the original plan. Some have been built differently (for example, saving happens when you start a timer, and the library uses a menu for edit and delete), and some are still on the roadmap.

1. **Home screen.** Landing page with the title and links to Set Timer, Timer Library and Settings.
2. **Setup screen.** Configure timers and cycles:
    - Add multiple intervals with "+ Add Interval", each with a duration input and a delete icon.
    - A cycle count, with an infinite-loop option that disables it.
    - "Start Timer", "Reset" and "Save" buttons.
3. **Save modal.** Name input with "Save" and "Cancel".
4. **Active timer screen:**
    - A big countdown for the current interval.
    - Smaller text such as "Interval 2 of 3, Cycle 1 of 5".
    - An overall progress bar.
    - Pause/Resume, Stop and Save controls.
5. **Timer library screen.** A list of saved timers with "Edit" and "Delete".
6. **Confirm delete modal.** "Do you want to delete the timer {name}?" with "Yes" and "No".
7. **Settings screen (optional):**
    - Default alarm order: drag to reorder sounds, with a play button to preview each one.
    - Light/dark theme.
    - Vibration on or off.
8. **History screen (optional).** A log of completed cycles: start time, cycles and total duration, with an option to delete entries.

</details>
