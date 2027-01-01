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
- **The set to try:** kettlebell swings, 15 at 16 kg, which wait for Done; 5 seconds' rest; an 8-second plank; then "New best", up from 14 reps. One button all the way (Done, Skip rest, Skip, Try it again), which keeps focus, and a line under it saying what's happening, read out as it changes. With reduced motion the ring steps each second rather than sweeping. Without JavaScript it's a picture of the first step.
- **Inside a workout:** Kettlebell full body set by set, under what the ring's colours mean: each exercise, the reps in each set, and the rests between, in the same colours. It's typed in the page, as are how long the workouts take (as Workouts says to someone new) and Bodyweight basics under **No kit? Start with this**, so change them if the ready-made workouts change (`built-in-workouts.ts`).
- **Start free** is never far away: at the top, after each part that shows workouts, and at the foot.
- **Moving as it's scrolled:** each part comes in once, as it's reached: words and rows rise, the two screens swing upright, Kettlebell full body fills in set by set, and "Build it. Run it. Beat it next time." is said a part at a time. The headline only moves, and is never hidden. With reduced motion, or without JavaScript, everything's simply there.
- **The two screens tilt:** with a mouse, each dips where it's pointed at, and goes flat again after. On a phone they tilt with the scroll: back as they come up the screen, flat in the middle and forward as they leave. It isn't the phone's own movement, as an iPhone asks permission for that. Not with reduced motion.
- **The swing moves,** as in the app: one swing filmed from the real figure, played round and round without sound while it's on screen, with a **Pause** of its own where the app has one. With reduced motion, or on a phone that won't play it by itself, it's a picture with **Play**.
- **Example numbers are believable:** the same bell, up a rep on some exercises, as the app suggests (one more rep first, a heavier bell at 20). The set to try and the pictures agree.
- **Why I made it** is Dan's own story, in their words, as in [marketing posts](../marketing-posts.md).
- **Testimonials** go after Why I made it, once there are some with permission to use them ([marketing](../marketing.md#collecting-testimonials)).
- **What it says** follows "What's true to say" in [marketing](../marketing.md): free while in beta, a paid version planned, and no price or date. Example numbers are said to be examples. The counts (13 kettlebell workouts, 7 workouts and 6 stretches with no kit, 142 exercises) are typed in the page, so change them as they grow.
- **Always dark,** as the app opens.

## Acceptance criteria

- Given a device that's new to the app, when I open `/`, then I see the page, and Start free opens the welcome screen.
- Given I've used the app here, when I open `/`, then Today opens, and `/?about` shows the page.
- Given I tap Done on the set, then the rest counts down by itself to the plank, and that to the new best.
- Given I scroll down, then each part comes in and stays; with reduced motion, it's all there already.
- Given a mouse over one of the app's screens, then it tilts, and goes flat when the mouse leaves; on a phone, it tilts as I scroll.
- Given the swing is playing, when I press Pause, then it stops.
- Given a phone of 320px or wider, then nothing is wider than the screen, and it passes axe.

## Platform notes

- **Web:** plain HTML in `src/sales/`, with its styles and script put into the one file by `tools/build-sales-page.mjs` (`npm run build:site`), which also renames the app's page to `app.html`. `vercel.json` serves that for every other address without a file extension; a missing script or picture gets the sales page rather than a 404, as Vercel adds a rule of its own on finding Angular in `package.json` (seen live, 2026-12-28). Browsers won't run or draw it, so nothing comes of it. `e2e/serve.mts` does the same, but with a 404. On a device that's opened the app, the service worker answers for both pages (NAV-10). `ng serve` doesn't have the page: to see it, run `npm run build:site`, then `node e2e/serve.mts 4400`, and open `/?about`.
- **Its pictures** are photographs of the app, and the swing a film of it (`swing.mp4`, about 100 kB, fetched only once it's scrolled to), made by `tools/shoot-sales-page.mjs`: run it again when the workout summary, an exercise's page or the swing's movement changes. The service worker doesn't keep the film, and its address has `?ngsw-bypass`, as Safari asks for films a part at a time.
- **Visits and speed** are counted as the app's are, only at loopworkouts.com.
- **Search engines** are given `https://www.loopworkouts.com/` as its address, where loopworkouts.com redirects.
- **The installed web app** starts at `/home` (`manifest.webmanifest`), with its `id` kept as `/`, what it was before, so phones that have it don't take it for another app.
- **Native apps:** not in them. They're built with `npm run build`, and open on Today.
