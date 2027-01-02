// A short workout, run by the scroll (index.html, `.session`): each step as the app shows it, its
// ring rolling in, with the app's own 3D figure doing it, turning as it's scrolled. Only with the
// scenes (sales.js); without them the page lists the steps instead (`.plan__list`, which says the
// same).
(function () {
    // `shows` is the exercise whose figure is shown, which tools/build-sales-page.mjs looks for
    const STEPS = [
        {
            shows: 'kettlebell-swing',
            kind: 'reps',
            name: 'Kettlebell swing',
            count: '15',
            detail: '16 kg',
            last: 'Last time: 14 @ 16 kg',
            label: 'Reps',
            says: 'Take as long as the set takes. It waits until you tap Done.',
        },
        {
            shows: 'kettlebell-swing',
            kind: 'rest',
            seconds: 30,
            name: 'Rest',
            detail: 'Then Push-up',
            label: 'Rest',
            says: "It counts you down and shows what's next, so you can get set.",
        },
        {
            shows: 'push-up',
            kind: 'reps',
            name: 'Push-up',
            count: '12',
            last: 'Last time: 11 reps',
            label: 'Reps, no kit',
            says: 'Nothing to lift but you, and it still remembers your reps.',
        },
        {
            shows: 'plank',
            kind: 'work',
            seconds: 40,
            name: 'Plank',
            label: 'Timed',
            says: "Hold on until the ring is full. It beeps when the time's up.",
        },
    ];
    const BUTTONS = { reps: 'Done', rest: 'Skip rest', work: 'Skip' };
    // As the ring's fill is in sales.js
    const FULL = 102;
    /** How far the figure turns while it's shown, in degrees. */
    const TURN = 80;
    /** How far through its step the ring's in place, and when it goes. */
    const [HERE, GOES] = [0.22, 0.86];
    /** How much of the scroll the steps have: the rest is the next scene's taking its place. */
    const STEPPING = 0.92;

    const session = document.getElementById('session');
    if (!scenes || !session) {
        return;
    }
    document.documentElement.classList.add('with-session');
    const part = (name) => document.getElementById(`session-${name}`);
    const [canvas, fill, along, done, pause] = ['figure', 'fill', 'along', 'done', 'pause'].map(
        part
    );
    const ring = session.querySelector('.ring');
    const balls = [...session.querySelectorAll('.ring__ball')];
    const card = session.querySelector('.session__rolls');

    let at = -1;
    let playing = true;
    /** How long the figure has moved for, in milliseconds, and when it last did. */
    let moved = 0;
    let before = 0;

    /** Shows a step, its card rolled in from the side it comes from. */
    function show(index) {
        const from = index < at ? -1 : 1;
        const first = at < 0;
        at = index;
        const step = STEPS[index];
        session.dataset.step = step.kind;
        session.dataset.next = step.kind;
        for (const name of ['name', 'count', 'detail', 'last', 'label', 'says']) {
            part(name).textContent = step[name] ?? '';
        }
        part('unit').textContent = step.kind === 'reps' ? 'reps' : '';
        done.textContent = BUTTONS[step.kind];
        fill.style.strokeDashoffset = '0';
        if (!first) {
            card.animate([{ transform: `translateX(${from * 45}%)`, opacity: 0 }, {}], {
                duration: 420,
                easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
            });
        }
    }

    figures.run(session, (now, scrolled) => {
        const share = Math.min(scrolled / STEPPING, 1);
        const steps = share * STEPS.length;
        const index = Math.min(Math.floor(steps), STEPS.length - 1);
        if (index !== at) {
            show(index);
        }
        const step = STEPS[index];
        const into = steps - index;
        along.style.transform = `scaleX(${share.toFixed(4)})`;
        if (step.seconds) {
            const gone = Math.min(Math.max((into - HERE) / (GOES - HERE), 0), 1);
            const left = Math.ceil(step.seconds * (1 - gone));
            part('count').textContent = `0:${String(left).padStart(2, '0')}`;
            fill.style.strokeDashoffset = String((1 - gone) * FULL);
        }

        // The ring rolls in from the right, and away to the left
        const came = index ? figures.eased(into, 0, HERE) : 1;
        const went = index < STEPS.length - 1 ? 1 - figures.eased(1 - into, 0, 1 - GOES) : 0;
        const rolled = 1 - came - went;
        ring.style.transform = `translateX(${(rolled * 130).toFixed(1)}%)`;
        ring.style.opacity = String((1 - Math.abs(rolled) * 0.8).toFixed(3));
        for (const ball of balls) {
            ball.style.transform = `rotate(${(rolled * 220).toFixed(1)}deg)`;
        }

        // The figure's there for all of its own steps, as one can have a few
        const from = STEPS.findIndex(({ shows }) => shows === step.shows);
        const to = STEPS.findLastIndex(({ shows }) => shows === step.shows) + 1;
        const entered = from ? figures.eased(steps, from, from + 0.3) : 1;
        const left = to < STEPS.length ? figures.eased(steps, to - 0.2, to) : 0;
        const aside = (entered - 1 + left) * 70;
        canvas.style.transform = `perspective(60rem) translateX(${aside.toFixed(1)}%) rotateY(${(-aside * 0.8).toFixed(1)}deg)`;
        const faded = step.kind === 'rest' ? 0.45 : 1;
        canvas.style.opacity = String((entered * (1 - left) * faded).toFixed(3));
        if (playing && step.kind !== 'rest') {
            // Nothing for time it was off screen, nor a frame's that's a touch before the last
            const passed = now - before;
            moved += passed > 0 && passed < 1000 ? Math.min(passed, 100) : 0;
        }
        before = now;
        figures.draw(canvas, {
            shows: step.shows,
            next: STEPS[to]?.shows,
            moved,
            yaw: ((steps - from) / (to - from) - 0.5) * TURN,
        });
    });

    done.addEventListener('click', () => {
        const { top, height } = session.getBoundingClientRect();
        const on = height - innerHeight;
        const there =
            at + 1 < STEPS.length
                ? ((at + 1.35) / STEPS.length) * STEPPING * on
                : on + innerHeight * 0.3;
        scrollTo({ top: top + scrollY + there });
    });
    pause.addEventListener('click', () => {
        playing = !playing;
        pause.textContent = playing ? 'Pause' : 'Play';
    });
    show(0);
})();
