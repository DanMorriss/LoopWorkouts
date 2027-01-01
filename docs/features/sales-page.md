# Sales page

The page at loopworkouts.com for people new to Loop Workouts: what it is, a set to try, and the way in. Until launch day it offers the free beta; the price and the trial go on it then (see [charging](../charging.md)).

## Stories

- **SAL-1** As someone who's followed a link, I want to see what Loop Workouts is and what it costs, so I can decide to try it.
- **SAL-2** As someone deciding, I want to try a set on the page, so I see how it works before starting.
- **SAL-3** As someone already using it, I want loopworkouts.com to open my app, not a page selling it to me.

## Rules

- **Who sees it:** anyone at `/` who isn't using the app on that device. These go straight on, before anything draws: someone welcomed, signed in or with workouts of their own, to Today; the installed app, to Today; the old address (`loop-workouts.vercel.app`), to the app, which moves them; and a sign-in that's come back to `/`, to You. After signing out it shows again, with **Open the app** at the top.
- **`/?about`** shows it to anyone, for Dan to look at and for links from people who use the app.
- **Start free** opens `/home`, so a new device is welcomed and set up as usual (NAV-3, NAV-4). Coming back from the welcome screen shows the page again, as nothing's been chosen yet.
- **The set to try:** kettlebell swings, 15 at 20 kg, which wait for Done; 5 seconds' rest; an 8-second plank; then "New best", up from 16 kg. One button all the way (Done, Skip rest, Skip, Try it again), which keeps focus, and a line under it saying what's happening, read out as it changes. With reduced motion the ring steps each second rather than sweeping. Without JavaScript it's a picture of the first step.
- **What it says** follows "What's true to say" in [marketing](../marketing.md): free while in beta, a paid version planned, no price or date, and nothing about beta users' free year. Example numbers are said to be examples. The counts (13 kettlebell workouts, 139 exercises) are typed in the page, so change them as they grow.
- **Always dark,** as the app opens.

## Acceptance criteria

- Given a device that's new to the app, when I open `/`, then I see the page, and Start free opens the welcome screen.
- Given I've used the app here, when I open `/`, then Today opens, and `/?about` shows the page.
- Given I tap Done on the set, then the rest counts down by itself to the plank, and that to the new best.
- Given a phone of 320px or wider, then nothing is wider than the screen, and it passes axe.

## Platform notes

- **Web:** plain HTML in `src/sales/`, with its styles and script put into the one file by `tools/build-sales-page.mjs` (`npm run build:site`), which also renames the app's page to `app.html`. `vercel.json` serves that for every other address without a file extension; a missing script or picture gets the sales page rather than a 404, as Vercel adds a rule of its own on finding Angular in `package.json` (seen live, 2026-12-28). Browsers won't run or draw it, so nothing comes of it. `e2e/serve.mts` does the same, but with a 404. On a device that's opened the app, the service worker answers for both pages (NAV-10). `ng serve` doesn't have the page: to see it, run `npm run build:site`, then `node e2e/serve.mts 4400`, and open `/?about`.
- **Its pictures** are photographs of the app, made by `tools/shoot-sales-page.mjs`: run it again when the workout summary or an exercise's page changes.
- **Visits and speed** are counted as the app's are, only at loopworkouts.com.
- **Search engines** are given `https://www.loopworkouts.com/` as its address, where loopworkouts.com redirects.
- **The installed web app** starts at `/home` (`manifest.webmanifest`), with its `id` kept as `/`, what it was before, so phones that have it don't take it for another app.
- **Native apps:** not in them. They're built with `npm run build`, and open on Today.
