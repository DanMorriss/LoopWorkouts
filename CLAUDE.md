# Loop Workouts

A workout app built around an interval timer, for phones first: Angular 22, signals, Signal Forms, Tailwind and SCSS, with Supabase for accounts and sync. It's zoneless and tested in a real browser (Vitest with Playwright).

These rules apply wherever Claude runs: on any machine, in the cloud or on a phone. Keep anything true of only one machine out of this file.

## Commands

Node is pinned in `.nvmrc`. CI (`.github/workflows/ci.yml`) runs these on every PR, and all must pass before it can merge:

```sh
npm ci
npx playwright install --with-deps chromium   # for the tests
npm run format:check                          # npm run format to fix
npm run lint                                  # component size, and the icon font's list
npm run unused                                # exports and dependencies nothing uses
npx ng test --watch=false --no-progress
npm run test:functions                        # the payment functions, in supabase/functions
npm run build
npm run e2e                                   # end-to-end, on the production build: e2e/README.md
npm run e2e:p1                                # just the P1 regression tests
```

`npm run build:site` is what Vercel runs: the build, then the sales page (`src/sales/`) put at `/`, with the app's page as `app.html` for every other address, and the service worker that opens it with no signal (`tools/build-service-worker.mjs`, which has to come last). The apps' build leaves it out.

`npm run native` builds the app and copies it into the iPhone and Android projects (`docs/native-apps.md`); CI doesn't run it.

`npm run e2e` builds the app first; `E2E_NO_BUILD=1 npm run e2e` reuses the last build when only the tests have changed, and `npm run e2e:ui` opens Playwright's UI. End-to-end specs are `e2e/*.e2e.ts` and import `test` from `e2e/fixtures.ts`, never from `@playwright/test`.

The compiler fails on unused locals and parameters, and the build on its budgets.

## Where things are

- **What to work on:** `TODO.md`, highest priority first; `docs/direction.md` explains the order.
- **What the app does:** `docs/features/`, with stories by stable id (e.g. `ALM-2`), rules, acceptance criteria and platform notes, for the web and what the native apps need beyond it.
- **The iPhone and Android apps:** this same code in a native shell (Capacitor, `capacitor.config.ts`, `ios/` and `android/`); `docs/native-apps.md` says how to build and try them. There's no second codebase: a feature for the apps is written here, with a plugin where the web can't do it.
- **Payments:** `docs/payments.md`, how paying on the website works and is set up, and what's left before it opens; `docs/iphone-payments.md`, the same for the iPhone app, through Apple. The server side is `supabase/functions/`, run by Supabase (Deno) and tested by Node.
- **Marketing:** `docs/marketing.md`, the brand voice, audience and what's true to say, for the marketing skills and any copy in the app.
- **Design:** `PRODUCT.md`, who the app is for and the scene it's used in, and `DESIGN.md`, the look (its tokens, type, components and rules), which the Impeccable skill (`/impeccable`) reads before any design work. Change `DESIGN.md` when the look changes. Its design hook (`.claude/settings.json`) checks UI files as they're edited.
- **Code:** `src/app/models/` is pure logic and data with no Angular in it; `src/app/shared/` is what several features use, and must not import from a feature; each other folder is a feature. The sales page is plain HTML in `src/sales/`, apart from the app.

## Reuse before you write

Duplication is the main way this codebase degrades, usually as one feature copying another. Before adding a component, style block or helper, look in these places. When something you need nearly exists, extend it. On writing the second copy of anything over a few lines, extract it in the same PR instead.

- **Components:** `shared/components/`: `dialog` (every dialog over the page), `search-field`, `equipment-chips`, `equipment-filter`, `filter-bar` (a list's search, Filters button and chips of what's on) and `filter-sheet` (what it opens), with `filter-choices` (a few chips to pick from in it) and `kind-switch` (All, Training or Stretches, or the `choices` given), `showcase` (a card's count, muscles and kit), `wheel-picker` and `labelled-wheel`, `icon`, `carousel` (cards swiped sideways, with dots), `swipe-tabs` (a page's own tabs, tapped or swiped between), `info-tip` (an ⓘ with a short tip), `rolling-number` (digits that roll into place), `infinity-switch`, `toggle-switch`, `workout-choice-dialog`, `workout-outline`, `body-map`, `muscle-chips`, `can-train-on` (the days of the week to pick) and more; `nav/top-bar` (a page's ‹ and title, kept at the top); `exercises/exercise-card` and `exercises/exercise-cards` (a list of them, with its count); `history/set-lines`; `history/summary-cards` (a row of numbers, rolling into place, over what they count).
- **Styles:** `src/styles/`: `_buttons` (`.btn-main`, `.btn-pill`, `.btn-icon`), `_forms` (`.picker-field`), `_menu`, `_segmented`, `_info`, `_dialog`; and these mixins: `_glass` (`glass-card`, `glass-tint`, `glass-lit`, `glass-bead`, `glass-surface`, `glass-shine`, `glass-thumb`, `glass-bar` with blur), `_panel-card`, `_consent` (`consent-line`, `consent-box`), `_type` (`display`, `small-type`, `page-title`, `page-hint`, `dialog-title`), `_interaction` (`hover`, `pressed`, `hit-area`, `link-button`, `text-link`), `_chart` (a chart and its Show as a table), `_muscle` (`muscle-shape`, a muscle drawn on a figure), `_swipe-track` (things side by side that a finger swipes between), `_chip`, `_showcase-card`. Don't write new button, chip or menu styles in a component.
- **Helpers:** `shared/format-time.ts` (`formatSeconds`), `shared/format-count.ts` (`counted`), `shared/focus-after-render.ts`, `shared/focus-left.ts` (focus tabbing out of a menu), `shared/bars-top.ts` (where the bars at the bottom of the screen start), `shared/reduced-motion.ts`, `injectSeen` (`shared/seen.ts`, whether a component's been on screen yet, for what moves in when it is), `shared/gesture.ts`, `HapticFeedback` (`shared/native/haptic-feedback.service.ts`, light taps in the apps), `shared/side-swipe.ts` (`SideSwipe`, a finger swiping something right), `shared/spring.ts`, `shared/stretch-slide.directive.ts` (`appStretchSlide`, a switch's knob, or a picker's or the tab bar's highlight, sliding, stretching as it goes), `injectTabInAddress` (`shared/navigation/tab-in-address.ts`, the tab chosen on a page kept in its address), `ExerciseStore.shownFor`, `injectStartWorkout` (`shared/run/start-workout.ts`), `injectThisWeek` (`shared/state/this-week.ts`, the plan's week from the stores), `DeletionStore.merge` (another copy's records merged into a store's), `BackupService.records()` (everything a backup or sync carries), `models/` (e.g. `stepKindName`, `exerciseHint`).
- **Tests:** `shared/testing/` (`makeWorkout`, `fakeReducedMotion`, `GestureClock` for a swipe's timing, `typeOnWheel`, fake sync, account and audio); end-to-end, `e2e/fixtures.ts` (`app`, `network`, `device`, the `onboarding`, `storage`, `now` and `deviceApis` options), `e2e/seed.ts` (`seed.workouts`, `seed.history`, `seed.settings`, `seed.plan`, `workout`, `run`), the page helpers `e2e/workout-page.ts` (`WorkoutPage`, `setWheel`), `create-page.ts`, `library-page.ts` and `history-page.ts`, and `e2e/supabase.ts` (`FakeSupabase`), `axe.ts` and `touch.ts` (`Finger`). The regression list they follow is `docs/regression-tests.md`.

Helpers that aren't about one component don't belong in a component's file, as importing it from elsewhere ties the two together.

## Angular and TypeScript

- Standalone components only. Don't set `standalone: true` or `changeDetection: OnPush`: both are the default in Angular 22.
- `input()`, `output()`, `model()` for two-way binding, and `viewChild()`, never the decorators. `inject()`, never constructor injection. `host: {}`, never `@HostBinding` or `@HostListener`.
- `@Service()` for new singletons, rather than `@Injectable({ providedIn: 'root' })`.
- Signals for state, `computed()` for what's derived, `linkedSignal()` for state that follows another source, and `set` or `update`, never `mutate`.
- Signal Forms (`@angular/forms/signals`) for forms.
- `@if`, `@for`, `@switch`; `[class]` and `[style]`, never `ngClass`, `ngStyle` or `CommonModule`. Keep logic out of templates, and don't assume globals such as `new Date()` are there.
- Lazy-load feature routes. Use `NgOptimizedImage` for static images.
- Strict TypeScript, no `any` (use `unknown`), and small components with one job. A component that's grown large should lose parts when next changed, not gain more. `npm run lint` fails a component or directive, or its template, over 300 lines of code. Split it rather than raising the limit or adding an exception: logic that only reads goes to a service for the page or plain functions, a gesture to a plain class beside the component (e.g. `card-gestures.ts`), and markup to a child with its styles, whose host can be `display: contents` to keep the layout.
- Inline templates for small components. Paths to external files are relative to the component.

## Styling

- **Every colour is a token** in `src/styles/_tokens.scss`, set for both dark and light themes; `theme-contrast.spec.ts` checks them. For a see-through version use `color-mix(in srgb, var(--token) 30%, transparent)`. No raw hex or `rgba()` in a component's styles.
- **Each class means one thing in a file.** A class name is on one kind of element, and defined in one place. Using the same name for two things lets the styles of one leak onto the other, and a parent's class beats a child's `:host` styles. The same goes for classes on a child component's element: only set spacing there.
- **Mixins, not global classes,** for what only some pages need: the global styles are part of the first download.
- **Budgets:** a component's styles fail the build over 4 kB, and the initial bundle over 500 kB. Fix that by moving a part into a child component rather than raising the limit. Icons are `app-icon` (Angular Material isn't used: its icon module brought its HTTP client into the first download, and its theme 17 kB into the global styles). The icon font (`public/fonts`, served from the app, not Google) has only the icons the app uses: after using a new icon, or the last of one, run `npm run icons` to rebuild it (`npm run lint` says when), and use `icon-outline` rather than an `_outline` or `_border` name.

## Accessibility

It must pass axe and meet WCAG AA: focus management, contrast, ARIA, and 44px touch targets (`hit-area`). Dialogs use `app-dialog`, which traps focus and closes by ‹ Back, Escape and a click outside; give them a sensible element to start on (`cdkFocusInitial`). When something opens, closes or disappears, say where focus goes, and test it. Respect reduced motion in anything that moves. `a11y.spec.ts` holds the axe checks: keep new ones light, as they run under a time limit.

## Before raising a PR

Check the diff, not only that it works:

1. **Duplication:** does this repeat something that exists? Search for it, and for what it's similar to.
2. **Leftovers:** anything now unused, including exports only their own test uses. Search the whole repo, not only `src/app` (`src/test-setup.ts` and `tools/` use things too).
3. **The rules above,** especially colours, one meaning per class, and no build warnings.
4. **Look at it:** for a visual change, run the app and look, in both themes and at phone width. Tests don't see layout.
5. **Docs in the same PR:** `TODO.md` (delete what's done, rather than ticking it; add any limitation to Known issues) and `docs/features/` (the feature's file and its status in the README) if behaviour changed. Search `README.md` and `docs/` for anything now out of date.

## Pull requests

- One batch of work, one branch off the latest `main`, one PR with `gh pr create --base main`. Don't stack PRs: Dan merges quickly, and a stacked one lands in the wrong branch.
- Dan merges. Don't merge, and once a PR is handed over don't add to it (`gh pr view <n> --json state` first if unsure); put follow-ups on a new branch.
- Describe it for a reviewer: summary, what changed, testing and known issues.
- `main` is protected. Watch `gh pr checks <n> --watch` and fix what fails. If CI hasn't started after a few minutes, closing and reopening the PR starts it.

## Things that have caught us out

- **GitHub Actions minutes run out:** the repository is private, with a monthly allowance, and CI uses up to 30 minutes for each push to a PR (in December 2026 it ran out on the 20th). Each push to a PR runs all of CI, so run the checks locally and push once, rather than pushing to see what fails. A Mac counts ten times over, so the iPhone workflows (`ios.yml`, `testflight.yml`) run only when they have to: don't add triggers to them, or push branches just to run them.

- **Zoneless tests:** a wheel's first jump to its value fires its scroll a frame later, so wait two `requestAnimationFrame`s before pressing a freshly shown wheel. A smooth glide can be cut short in the test browser, so use `fakeReducedMotion(true)` when a test changes a wheel from code and then saves.
- **Signal Forms:** array rows are tracked by a hidden symbol on each object, which spreading copies, so a new row made with `{...otherRow}` shares its identity (NG01904): copy named fields instead. Closing a form inside its submission action leaves it stuck submitting.
- **Full test runs:** `maxWorkers` is 2 in `vitest-base.config.mts` on purpose: with more pages, the 3D demos' software WebGL starves the others of frames, and timing tests fail at random, without the run getting any quicker. Don't raise it. If a timing test fails anyway, look for a new cause before rerunning. Don't kill a running `ng test` and start another straight away.
- **Web workers in tests:** Vite asks for a built worker with `?worker_file` and gets a 404, so the app's fallback runs instead, silently; `vitest-base.config.mts` strips the query. A test of something drawn in a worker waits for the picture (`vi.waitFor`), as it comes a moment after it's asked for.
- **Dev server:** a new Angular entry-point import can give lazy pages a second copy of Angular (NG0203). Restart `ng serve` before debugging that.
- **Port 4300 is the end-to-end tests':** locally, Playwright reuses whatever is already on it, so an `ng serve` there gets tested instead of the production build, slowly and with failures that look random. The tools that screenshot the app (`tools/shoot-demos.mjs`, `tools/build-share-image.mjs`) use `ng serve --port 4400`, the `demos` config in `.claude/launch.json`.
- **Typing in end-to-end tests:** a dialog takes focus a moment after it opens, so `page.keyboard.type()` straight after opening one can send the first keys elsewhere, at random. Assert the box `toBeFocused()` first (as `WorkoutPage.swapTo()` does), or `fill()` it.
- **Drag and drop:** the CDK sorts by top edge, so hide a row by shrinking it in place, not with `display: none`. Check real drags with Playwright against `ng serve`, as simulated drags in Vitest are unreliable.
- **Built-in content:** ids of ready-made workouts, plans and exercises are fixed once released. See `docs/writing-exercises.md`.
- **Searching on a Mac:** `git grep -E` there doesn't understand `\s` or `\b`, so a pattern can find nothing without saying so. Use `[[:space:]]`.

## Reviewing the whole codebase

When asked for a review: search for what the rules ban; run the unused-code check above, whose `knip.json` skips test helpers and doesn't count tests as a use; look for blocks repeated across files, including SCSS and templates, not just TypeScript; check every build warning; and read what changed most since the last review. Check each finding by reading the code, and confirm a suspected visual bug in the running app. Report findings by value, and don't change code until asked.
