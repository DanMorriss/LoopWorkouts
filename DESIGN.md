---
name: Loop Workouts
description: The workout timer that remembers what you lifted
colors:
    night-page: '#070b12'
    frost-text: '#e5ebf5'
    frost-text-strong: '#f0f9ff'
    slate-muted: '#bfccdd'
    panel-glass: 'rgba(15, 23, 42, 0.35)'
    card-glass: 'rgba(51, 65, 85, 0.22)'
    control-glass: 'rgba(15, 23, 42, 0.75)'
    raised-navy: '#0f172a'
    slate-line: 'rgba(148, 163, 184, 0.45)'
    sky-accent: '#38bdf8'
    cyan-glow: '#22d3ee'
    cta-cyan-top: '#67e8f9'
    cta-cyan-bottom: '#0ea5c6'
    cta-ink: '#032029'
    work-pink: '#fda4af'
    rest-blue: '#38bdf8'
    reps-violet: '#a78bfa'
    danger-red: '#dc2626'
    favourite-red: '#ef4444'
typography:
    display:
        fontFamily: "Audiowide, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        fontSize: '1.6rem'
        fontWeight: 400
        letterSpacing: 'calc((1.25rem - 1em) * 0.04)'
    dialog-title:
        fontFamily: "Audiowide, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        fontSize: '1.3rem'
        fontWeight: 400
    headline:
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
        fontSize: '1.5rem'
        fontWeight: 600
        lineHeight: '2rem'
    title:
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
        fontSize: '1.25rem'
        fontWeight: 600
        lineHeight: '2rem'
    body:
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
        fontSize: '1rem'
        fontWeight: 400
        lineHeight: 1.45
    hint:
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
        fontSize: '0.85rem'
        fontWeight: 400
        lineHeight: 1.5
    label-caps:
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
        fontSize: '0.8rem'
        letterSpacing: '0.05em'
rounded:
    sm: '0.5rem'
    control: '0.75rem'
    card: '1.5rem'
    row: '1.25rem'
    dialog: '0.9rem'
    sheet: '1rem'
    pill: '999px'
spacing:
    gap: '0.5rem'
    gutter: '0.75rem'
    card: '1rem'
components:
    button-main:
        backgroundColor: '{colors.cta-cyan-bottom}'
        textColor: '{colors.cta-ink}'
        rounded: '{rounded.pill}'
        padding: '0 1.6rem'
        height: '52px'
    button-main-small:
        backgroundColor: '{colors.cta-cyan-bottom}'
        textColor: '{colors.cta-ink}'
        rounded: '{rounded.pill}'
        padding: '0 1.1rem'
        height: '44px'
    button-main-round:
        backgroundColor: '{colors.cta-cyan-bottom}'
        textColor: '{colors.cta-ink}'
        rounded: '{rounded.pill}'
        size: '80px'
    button-pill:
        textColor: '{colors.frost-text}'
        rounded: '{rounded.pill}'
        padding: '0 1rem'
        height: '44px'
    button-icon:
        backgroundColor: '{colors.control-glass}'
        textColor: '{colors.frost-text}'
        rounded: '{rounded.pill}'
        size: '44px'
    chip:
        backgroundColor: '{colors.control-glass}'
        textColor: '{colors.frost-text}'
        rounded: '{rounded.pill}'
        padding: '0 0.8rem'
        height: '36px'
    panel-card:
        backgroundColor: '{colors.card-glass}'
        rounded: '{rounded.card}'
        padding: '{spacing.card}'
    picker-field:
        backgroundColor: '{colors.control-glass}'
        textColor: '{colors.frost-text}'
        rounded: '{rounded.control}'
        height: '44px'
    dialog:
        backgroundColor: '{colors.raised-navy}'
        rounded: '{rounded.dialog}'
---

# Design System: Loop Workouts

## Overview

**Creative North Star: "The Training Partner"**

Loop Workouts should feel like someone who trains with you: it counts you through, tells you what's next, and remembers what you did last time. Warmth beats gadgetry. The look is a dark navy night with a soft sky-and-cyan glow, glassy panels the page shows through, and frosted bars floating over the bottom. At its centre is the workout's ring, whose pink, blue and violet tell you at a glance whether you're working, resting or on reps.

The system is tactile and physical, close to iOS. The main button is a raised, lit pill, every button shrinks a little as it's pressed, things move on a critically damped spring, and the bars are frosted glass. Physical doesn't mean busy: motion answers a touch or marks a change in the workout, and nothing moves just to be looked at. Hierarchy comes from size and weight in the system's own face. Audiowide, the display face, is kept for page titles and the workout's big numbers, and gives the app its character.

Dark is the default theme. Light is the same set of roles, each retuned for contrast on a pale page rather than inverted. Both meet WCAG AA, checked in tests.

**Key Characteristics:**

- A dark navy page with a faint patch of cyan and one of blue, under cards of clear glass lit along their tops.
- The ring's phase colours carry meaning: work pink, rest blue and reps violet.
- One raised cyan pill per screen for the main action.
- Clear glass, floating pill bars at the bottom (the tabs, the run bar and Undo).
- Pills and soft rounded cards; nothing sharp-cornered.
- Spring motion that settles without a bounce (but for the stretch and squash of a switch, a picker or the tab bar), and a still version for reduced motion.

## Colors

The palette is cool and night-time: navy and slate neutrals, sky and cyan for what's live or tappable, and three phase colours kept for the workout. Every colour is a token in `src/styles/_tokens.scss`, set for both themes. The frontmatter gives the dark theme's values; the light theme's are in `.impeccable/design.json`.

### Primary

- **Sky Accent** (`--accent`): focus rings, links, a chosen chip's tint and selected states. It's the colour of "this is the one you've picked".
- **Cyan Glow** (`--glow`, with `--glow-soft`, `--glow-text` and `--glow-dot`): what's live, such as the ∞ switch's light, the tab bar's selected tab and the muscles mainly worked on the body map.
- **Start Cyan** (`--cta-top` to `--cta-bottom`, with `--cta-ink` for its label): the gradient on the one main button, and the colour of the ∞ logo's light.

### Secondary

- **Work Pink** (`--work`): timed steps, filling the ring clockwise, and their badges and edges.
- **Rest Blue** (`--rest`): rest, filling the ring anticlockwise. It's the accent's value too, so anything in Create that isn't a phase (a superset's edge and line, a heading's) is a neutral grey rather than the accent, or it would read as a rest.
- **Reps Violet** (`--reps`): rep steps, with a full, still ring and the count on its face. It also edges tags such as "New best".

### Tertiary

- **Plan colours** (`--plan-1` to `--plan-4`: cyan, amber, green and orange): to tell a ready-made plan's workouts apart on its week, each numbered too. Never a phase colour, which would say work, rest or reps (until 2026-11-24 the second and third were the reps violet and work pink); `theme-contrast.spec.ts` checks it. On the week they're **beads**: small balls of glass (`glass-bead`) with a white icon (`--bead-ink`), darkened in the middle for it (`--bead-deep`).
- **Danger Red** (`--danger`, `--danger-soft`, `--danger-strong`): deleting, and a swipe about to delete.
- **Favourite Red** (`--favourite`; `#dc2626` in the light theme): a favourite's filled heart, so it isn't taken for a workout card's ▶ beside it (it was the accent until 2026-12-07).

### Neutral

- **Night Page** (`--page-bg`, and `--page-paint`'s air and gradient): the page itself, painted on a layer fixed to the screen. Its air (`--page-glow-1` cyan and `--page-glow-2` blue, since 2026-12-24) is there for the glass to be seen against; the workout page has its own instead, in the step's colour.
- **Frost Text** (`--text`, `--text-strong`) and **Slate Muted** (`--text-muted`): body text, titles and hints.
- **Glass surfaces** (`--panel`, `--card`, `--control`, `--control-hover` and `--raised`), from the page up: each is a touch more solid than the one under it, and cards and controls are lit along their tops (`--card-sheen`). Dialogs use the near-solid `--raised`.
- **Chrome** (`--chrome`): the frosted bar at the top of a page.
- **Glass** (`--glass` and its `--glass-…` tokens): the bars floating over the bottom, clear, with a bright edge where light catches them. Words on it use `--glass-text` and `--glass-accent`, which hold 4.5:1 over anything.
- **Slate Lines** (`--border-soft`, `--border`, `--border-strong`): dividers, control edges and pressed edges.

### Named Rules

**The Phase Colour Rule.** Pink, blue and violet mean work, rest and reps, everywhere. Don't use them for anything else (decoration, categories or brand accents), or the ring stops reading at a glance.

**The One Main Button Rule.** A screen has at most one `.btn-main`. Everything else is a `.btn-pill`, `.btn-icon` or `.btn-add`.

**The Token-Only Rule.** No raw hex or `rgba()` in a component's styles. A see-through version of a token is `color-mix(in srgb, var(--token) 30%, transparent)`.

## Typography

**Display Font:** Audiowide (falling back to the system face)
**Body Font:** the system's own face (San Francisco on Apple devices, Segoe UI or Roboto elsewhere)
**Icon Font:** Material Symbols Outlined, for icons only (`app-icon`), served from the app with just the icons it uses (`public/fonts`, `npm run icons`), never for text

**Character:** a wide, rounded, slightly technical display face for the moments that matter, the workout's numbers and each page's title, over a system face tuned for reading at every size.

### Hierarchy

- **Display** (Audiowide, 400, 1.6rem for a page's title and 1.3rem for a dialog's): page titles, dialog titles and the workout's big numbers, and a showcase card's title (1.1rem) and count. Its tracking follows its size: none at 1.25rem, tighter as it grows (`display-tracking`). The one larger use is the name on the welcome screen, 1.75rem: the app's wordmark, once, rather than a page's title. Each of the setup's questions is its page's title (`page-title`).
- **Headline** (system, 600, 1.5rem, 2rem leading): a page's main heading in the reading face.
- **Title** (system, 600, 1.25rem, 2rem leading): a section's heading, as on Settings (`section-title`, 1.3 leading there, so a two-line heading stays together).
- **Code** (the system monospace, 0.85rem): only where text is code to be read as written, as the box Bring in a plan pastes an AI's reply into.
- **Body** (system, 400, 1rem, 1.45 leading): everything else. Sizes are in rem, so they follow the browser's text size.
- **Hint** (system, 0.85rem, 1.5 leading, muted): the line or two under a title saying what the page is for (`page-hint`).
- **Small and caps** (`small-type`, `caps`): anything 0.75rem or under is tracked out a little, and capitals more (0.05 to 0.07em), as they read as a block when set close.

### Named Rules

**The Display Is for Moments Rule.** Audiowide is for page titles, dialog titles and the workout's numbers, and nothing else, but for a showcase card's title and count (`_showcase-card`, `showcase-count`: a workout's, a plan's or a workout done's card), each card's one moment. Any other card's title is in the system face, 600. It has one weight, so never bold it.

**The Steady Digits Rule.** Numbers that tick use `tabular-nums` in the system face. Audiowide has no such digits, so the workout's countdown gives each digit a fixed-width cell (`ClockDigitsComponent`).

## Layout

Phones come first, in one column with a 0.75rem gutter (or the safe area, if it's wider). The page reaches the screen's edges (`viewport-fit=cover`) and keeps clear of the notch and rounded corners. Below 640px, dialogs become sheets from the bottom; at 640px and up they sit in the middle of the page. On a short phone (740px tall or less) the workout's ring may go down to 15rem, so Up next and the controls always fit under it. On a phone the ring is whole, with Up next under it and the controls at the foot of the screen; only your note, on a short phone, lies over the ring's foot, in glass its colour shows through. From 640px wide the workout's ring grows to 30rem, its words with it. On a wide landscape window (900px and up), the workout page is two columns: the ring on the left, up to 36rem and as tall as the window allows, and the rows above it, Up next and the controls beside it.

The bars float over the bottom of the page: the tab bar (3.75rem), the run bar above it while a workout's going (3.5rem), and Undo above that after a delete (3.25rem), each 0.5rem apart. `--bars-height` adds up what's showing, so pages leave room for them. A page's own top bar (`src/app/nav/top-bar/`) stays at the top, and focus scrolls clear of both.

Where a page with no tab bar has its main action (the welcome screen's Start without an account, the setup's Next), it's fixed to the bottom of the screen, in thumb reach and in the same place from screen to screen (`bottom-actions`, `src/styles/_bottom-actions.scss`). The page scrolls under it and fades out above it, painted as the page is there, so no band of another colour shows behind the buttons.

Spacing is small and steady: 0.5rem between related things, 0.75rem at the edges and 1rem inside a card. Touch targets are at least 44px, with `hit-area` adding the difference to anything drawn smaller, such as 36px chips.

### Named Rules

**The Arm's-Length Rule.** On the workout page, the step, the time and what's next must read from a metre or two away, and the next action is one big tap target.

## Elevation & Depth

Depth comes from layers of glass more than from shadows. Each surface (panel, card, control, raised) is a little more solid than the one under it, and the floating bars and dialog overlays blur what's behind them. Shadows are few and do a job: the raised main button, dialogs, and the bars' lit top edge.

### Shadow Vocabulary

- **Main button** (`inset 0 1px 0 var(--cta-edge), inset 0 -2px 0 var(--cta-shade), 0 2px 4px var(--cta-near), 0 8px 18px -6px var(--cta-far)`): a lit top edge and a shaded bottom make it raised, and a tight and a wide teal shadow set it on the page. It deepens on hover and flattens when pressed.
- **Dialog** (`0 18px 40px var(--shadow)`): lifts a dialog off its blurred overlay.
- **Glass bars** (the `glass-bar` mixin, `src/styles/_glass.scss`: the tabs, the run bar, Undo and Progress's tabs, and on the workout page your note and Up next, whose foot is lit in the next step's colour): a light blur, so shapes and colours show through as the page scrolls under, dimmed in the dark theme to keep the words readable.
- **Cards** (`glass-card`): a lit top edge, a sheen down their first 6rem and a soft shadow under them (`0 14px 34px -8px var(--shadow)`), with no blur: only the page's still air is behind them, and a list may have a hundred. A list's rows (`glass-lit`) have the lit top alone.
- **Glass with nothing behind it** (`glass-surface`, the same file: the workout page's header, ⌄, Skip and Later): the same lit edges and sheen with no blur, which would be drawn again each frame for nothing.
- **Frosted top bar** (`backdrop-filter: blur(20px) saturate(180%)` on `--chrome`).

### Named Rules

**The Glass, Not Glow Rule.** Depth is glass and a soft shadow, never a glow lighting up the page around a button. A glow under the main button was tried and was too much. The one glow is the ring's own flash as Done is pressed, a cue of the workout's, not decoration (a plan's marks and the switch's knob glowed until 2026-11-24); the step strip's current segment is told by being filled and taller, not by a glow. The workout page's air, two faint patches of the step's colour behind everything (since 2026-12-24), is there for its glass to be seen against, not a light on the page: keep it under a fifth. So is every other page's, a patch of cyan and one of blue (the same day), and text must hold 4.5:1 where it's strongest (`theme-contrast.spec.ts`).

**The Honest Fallback Rule.** With reduced transparency, the glass goes solid in the colour it showed, and blurs drop. With more contrast, every surface gets a defined edge.

## Shapes

Soft and friendly: pills for anything tappable and short, and gently rounded cards. Corners are 999px for buttons, chips, tags and the bars; 0.75rem for fields and add buttons (a search is a pill); 1.5rem for cards; 1.25rem for a list's rows and what's inside a card; 0.9rem for dialogs; and 1rem across the top of a sheet. Nothing has square corners. The ring and the round Pause button are full circles.

## Components

### Buttons

Tactile: each shrinks a little the moment it's pressed (`pressed-scale`), and springs back.

- **Main** (`.btn-main`): a raised lens of cyan glass, light pooled along its top and at its foot, 52px tall, its label in `--cta-ink` at 1.0625rem and 600. A band of light crosses it once, soon after the screen opens, and then rests. `--small` is 44px, beside a page's title; `--round` is an 80px circle for the workout's big button, whichever is the one to press now (Pause, ✓ Done on a rep step, ▶ Start while waiting), and Resume, with a deeper press and no band.
- **Pill** (`.btn-pill`): any smaller action, outlined in `--border` with a faint sheen on no fill, 44px tall. On hover or press, its edge strengthens and it fills with `--control`. `--danger` is for Delete.
- **Icon** (`.btn-icon`): a 44px outlined circle on `--control`, for an icon on its own. `--accent` is clear glass lit cyan at its rim and foot, with a `--glow-text` icon, for the one that starts something in a list of them: a workout card's ▶, 60px, which was a lit `.btn-main--round` on every card until 2026-11-24.
- **Add** (`.btn-add`): a dashed 0.75rem box in the colour of what it adds (work, rest, reps or a heading).
- **Focus:** a 2px `--accent` outline, offset 2 to 4px.

### Chips

- **Style:** a 36px pill on `--control`, lit along its top (`glass-lit`), with a `--border` edge, 44px to a finger.
- **State:** picked (`aria-pressed`) has the chosen tab's lens (`glass-thumb`), with a 2px `--glow` edge, and a ✓. The setup's answers, on glass with 1.25rem corners, are picked the same way. A filter that's on (`chip-picked`), under a page's search, has the same look and a ×, which takes it off. Tags (`tag`) are smaller, unpressable and edged in `--reps`. The **Ready-made** badge is a neutral tag, `--control` on a `--border` edge with `--text-muted` words, as it's on most workouts (in the accent's picked tint until 2026-11-24).

### Cards / Containers

- **Style:** a sheet of glass (`glass-card` in `src/styles/_glass.scss`, which `panel-card` and `showcase-card` are made of; since 2026-12-24): see-through `--card`, a sheen from its top left, a 1px `--glass-edge` and a soft shadow.
- **Corner Style:** 1.5rem.
- **Internal Padding:** 1rem (`panel-card`).
- **The one to notice** (`glass-tint`): a slab tinted from the left in its colour, for today's workout in its plan colour, new bests, Sign in and an offer. One kind on a page, but for Create's steps, each tinted in what it is: work pink, rest blue or reps violet (a superset grey, and a heading, only a label, plain).
- **Held and dragged** (`showcase-card-solid`): solid, as it's over others.

### Inputs / Fields

- **Style:** a 44px field (`.picker-field`) on `--control` with a 1px `--border` and 0.75rem corners.
- **Focus:** the `--accent` outline.
- **Wheels:** times, reps and weights are picked on iPhone-style wheels (`wheel-picker`), swiped, scrolled or typed.

- **Switches, pickers and the tab bar:** a switch's knob, a picker's highlight (`.segmented`) and the chosen tab's are the one thing that's soft: each stretches as it sets off, travels at its own size, and squashes against the end before settling (`appStretchSlide`). It never goes past the end, and stretches by a third at most.

### Navigation

- **Tab bar:** a floating, frosted pill along the bottom with five tabs (Today, Workouts, Exercises, Progress and You). The selected tab sits on a lens (`glass-thumb`, as a picker's highlight and Progress's tabs have): an `--accent-soft` pill edged in `--glow` and lit cyan at its foot, which slides between tabs, stretching and squashing as a picker's highlight does.
- **Workout progress bar:** a 44px pill along the top of the workout page, in glass (`glass-surface` and `glass-shine`), with the title in the display face inside it over a fill of 36% `--glow`, a line of light along the fill's top, clear of the title; the time done and left are under it, small and muted. No edge line or glow on the fill, as it runs behind the title.
- **Tabs within a page** (`swipe-tabs`, on Progress, an exercise's page and, `fitted` among other things on its page, the plans to join on): a picker's row (`.segmented`) on the bars' glass, kept under the top bar, over parts swiped between edge to edge. For a page whose parts are each looked at on their own; nothing inside a part swipes sideways too, but the demo's figure, which turns. On a page that swipes back, the first tab leaves a swipe right to it (`backFromFirst`).
- **Run bar:** a workout that's going floats above the tabs, like a music app's mini player but read like a stopwatch: the step over the workout's name, the time large at the right in `tabular-nums` (never cut short; the names give way), a flat dot in the phase colour (no glow), the one button to press now (Pause, Resume, ✓ Done or Start), and ⋯ for the rest, in a menu that opens upwards. Paused, the step and time go muted, as the ring greys out.
- **Menu rows:** on You, grouped on `glass-card` sheets with a divider between rows: each 52px, its name, what it's set to under it where there's something to say, and a › (`app-account-row`). Its page slides in.
- **Top bar:** a page's ‹ and title, kept at the top.

### Dialogs

On `--raised`, with 0.9rem corners and the dialog shadow over a blurred `--overlay`. On a phone, a dialog is a sheet from the bottom with a grab handle, which can be dragged away. Each closes by ‹ Back, Escape or a click outside. All of this is `app-dialog`'s, and so is:

- **Its buttons, at its foot** (`dialogActions`), held there as the rest scrolls: the main button first, every button the full width, stacked. A dialog doesn't lay out its own.
- **Focus starts on its title**, so it's read from the top and a phone's keyboard doesn't open over it; only a decision starts on its safe answer (`cdkFocusInitial`, e.g. Keep editing).
- **Its title, small, beside ‹ Back** once it's scrolled up under the top, as a page's top bar does.
- **Nothing typed is lost by accident:** with something unsaved (`unsaved`, saying what), every way of closing it asks "Discard your changes?" first, and a drag springs back. A question that must be answered (`dismissable` false) has no ‹ Back and closes only by its own buttons.

### The workout ring (signature)

A glass ball in a glass tube, which fills as each step goes by, clockwise in work pink and anticlockwise in rest blue, and is full and still in reps violet. The fill has rounded ends. The ball (since 2026-12-24) is a picture of light traced through a real sphere (`tools/build-glass.mjs`): a window reflected at its top left, a strip of light down its right, and the light it gathers at its foot, all kept to the rim. It's deep in the phase colour in the middle, for white words, and bright at the edge in the dark theme; in the light theme it's pale, with dark words (`--ball-work`, `--ball-rest`, `--ball-reps`, `--face-ink`, `--face-muted`). The window's reflection glides round to its place once as a step starts; otherwise the glass is still. The ring's track is dark in both themes, as the phase colours need it to stand out. The step's kind and name are on its face, and the big thing is the time on a timed step or a rest and the count on a rep step, each at `min(4rem, 17.4cqi)`, with the name a step smaller over a clock. Each step rolls in like a drum, and a timed step's last 3 seconds pop.

### The sales page

`src/sales/` (loopworkouts.com, for people new to it) is the app's look at a larger size: its tokens, buttons and glass, always dark, as the app opens. The ring is the hero, and works: a set to try. Its headline and section headings are in Audiowide, up to 3.5rem, the one place they go past a page title's size. Violet, blue and pink still mean reps, rest and timed steps there, in the ring and the picture of a workout. It shows the piece of the app that does each job (the ring, the figure, the body, the bars), made from the app's own data, rather than whole screens. It's the one place the scroll moves, since it's seen once or twice rather than every day: tall parts hold still while things come through them, from the sides, from far off and past you, and it all plays backwards when scrolled back (`_scenes.scss`, whose `in-scene` mixin says when in a part's scroll something moves). Only `transform`, `opacity` and a colour move. Each part takes the last one's place on the screen, so it isn't a long page of things flying in. Where a browser can't, parts rise in once each (`.enter` and `.enter-each`), and with reduced motion it's all simply there. Two cards tilt under the mouse (`.tilt`). **Start free** is the only `.btn-main`: at the top, after the ready-made workouts, and at the foot. **Open the app** is a plain link, as it's for people who have it.

## Do's and Don'ts

### Do:

- **Do** keep pink, blue and violet for work, rest and reps only (The Phase Colour Rule).
- **Do** use one `.btn-main` per screen, and the shared `.btn-pill`, `.btn-icon`, `chip` and `panel-card` styles from `src/styles/` rather than new ones.
- **Do** take every colour from a token, set for both themes, with `color-mix` for a see-through version.
- **Do** make every touch target at least 44px, with `hit-area` where it's drawn smaller.
- **Do** move things on the spring (`--ease-spring`, 0.45s), with a still or faded version for reduced motion.
- **Do** keep Audiowide for page titles, dialog titles and the workout's numbers, never bolded.
- **Do** keep it warm and encouraging: progress is beating your last time.

### Don't:

- **Don't** go gym-bro: no black and neon red, shouty capitals or "beast mode" energy.
- **Don't** make it a clinical dashboard: no dense grey tables or walls of charts that turn training into admin. A chart has a job and a Show as a table.
- **Don't** add glows that light up the page, or motion that asks for attention after it has it (the main button's band crosses once).
- **Don't** add motion to the workout page beyond its own cues: the ring, the pulse before the next step, the drum roll and the reflection that glides with it.
- **Don't** use raw hex or `rgba()` in a component, or a second meaning for one class name.
- **Don't** change the ∞ logo, the ring's phase colours or Audiowide: `PRODUCT.md` keeps them.
