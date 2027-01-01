// The sales page's set to try (index.html): reps that wait for Done, a short rest, a short
// plank, then the new best, as the app runs them. Everything's in the page already but the
// button, so without this it's a picture of a set.
(function () {
    const STEPS = [
        {
            step: 'reps',
            name: 'Kettlebell swing',
            count: '15',
            unit: 'reps',
            detail: '16 kg',
            last: 'Last time: 14 @ 16 kg',
            button: 'Done',
            says: "On reps, it waits for you. Tap Done when you've finished your set.",
        },
        {
            step: 'rest',
            name: 'Rest',
            seconds: 5,
            detail: 'Then Plank',
            button: 'Skip rest',
            says: 'Set saved. Now it counts your rest and shows what comes next.',
        },
        {
            step: 'work',
            name: 'Plank',
            seconds: 8,
            detail: 'Then finish',
            button: 'Skip',
            says: 'On timed steps, hold on until the ring is full.',
        },
        {
            step: 'best',
            name: 'New best',
            count: '15',
            unit: 'reps',
            detail: 'Swing @ 16 kg',
            last: 'Up from 14',
            button: 'Try it again',
            says: 'You beat last time, and it remembers for the next one.',
        },
    ];
    const part = (name) => document.getElementById(name ? `demo-${name}` : 'demo');
    const [demo, fill, button] = [part(), part('fill'), part('button')];
    // The fill's length, a touch past the ring's 100 so its ends meet (sales.scss)
    const FULL = 102;
    let at = 0;
    let timer;

    function show(index) {
        clearInterval(timer);
        at = index % STEPS.length;
        const { step, seconds, ...words } = STEPS[at];
        demo.dataset.step = step;
        button.textContent = words.button;
        for (const name of ['name', 'count', 'unit', 'detail', 'last', 'says']) {
            part(name).textContent = words[name] ?? '';
        }
        // Empty at once, before it starts to fill
        fill.style.transition = 'none';
        fill.style.strokeDashoffset = seconds ? String(FULL) : '0';
        if (!seconds) {
            return;
        }
        const ends = performance.now() + seconds * 1000;
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        part('count').textContent = String(seconds);
        fill.getBoundingClientRect();
        if (!still) {
            fill.style.transition = `stroke-dashoffset ${seconds}s linear`;
            fill.style.strokeDashoffset = '0';
        }
        timer = setInterval(() => {
            const left = Math.ceil((ends - performance.now()) / 1000);
            if (left <= 0) {
                show(at + 1);
                return;
            }
            part('count').textContent = String(left);
            if (still) {
                fill.style.strokeDashoffset = String((left / seconds) * FULL);
            }
        }, 100);
    }

    button.hidden = false;
    button.addEventListener('click', () => show(at + 1));
})();

// What comes in as it's scrolled to (sales.scss, `.enter`), once each. Hidden only from here, so
// without this, or with reduced motion, everything's simply there.
(function () {
    if (
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !('IntersectionObserver' in window)
    ) {
        return;
    }
    for (const group of document.querySelectorAll('.enter-each')) {
        [...group.children].forEach((child, i) => child.style.setProperty('--turn', String(i)));
    }
    for (const sets of document.querySelectorAll('.plan__sets')) {
        [...sets.children].forEach((child, i) => child.style.setProperty('--set', String(i)));
    }
    const seen = new IntersectionObserver(
        (entries) => {
            for (const { target, isIntersecting } of entries) {
                if (isIntersecting) {
                    target.classList.add('entered');
                    seen.unobserve(target);
                }
            }
        },
        // A little way up the screen, so it is seen coming in, or anywhere above it, for
        // what a quick scroll went past
        { rootMargin: '100000px 0px -12% 0px' }
    );
    document.documentElement.classList.add('moves');
    document.querySelectorAll('.enter, .enter-each').forEach((each) => seen.observe(each));
})();

// The app's screens tilting: towards the mouse, or on a phone with the scroll, leaning back as
// they come up the screen, flat in the middle and forward as they leave. It's their frame that
// tilts, inside the figure, so coming in (above) has the figure to itself.
(function () {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    const mouse = matchMedia('(hover: hover) and (pointer: fine)');
    // The most it turns, in degrees, and about how long it takes to catch up, in ms
    const MOST = { x: 10, y: 14 };
    const CATCH_UP = 110;

    document.querySelectorAll('.tilt').forEach((card, i) => {
        // The figure holds still as its frame tilts, so the edges don't slip from the mouse
        const figure = card.parentElement;
        // Each leans from its own side, as they come in
        const side = i % 2 ? 1 : -1;
        const now = { x: 0, y: 0 };
        let to = { x: 0, y: 0 };
        let last = 0;
        let frame = 0;

        function step(time) {
            const share = 1 - Math.exp(-Math.min(time - last, 50) / CATCH_UP);
            last = time;
            now.x += (to.x - now.x) * share;
            now.y += (to.y - now.y) * share;
            const there = Math.abs(to.x - now.x) + Math.abs(to.y - now.y) < 0.02;
            if (there) {
                Object.assign(now, to);
            }
            card.style.transform =
                now.x || now.y
                    ? `perspective(60rem) rotateX(${now.x.toFixed(2)}deg) rotateY(${now.y.toFixed(2)}deg)`
                    : '';
            frame = there ? 0 : requestAnimationFrame(step);
        }
        function tilt(x, y) {
            to = { x: x * MOST.x, y: y * MOST.y };
            if (!frame) {
                last = performance.now();
                frame = requestAnimationFrame(step);
            }
        }

        figure.addEventListener('pointermove', ({ pointerType, clientX, clientY }) => {
            if (pointerType === 'touch' || !mouse.matches) {
                return;
            }
            const { left, top, width, height } = figure.getBoundingClientRect();
            tilt(1 - (2 * (clientY - top)) / height, (2 * (clientX - left)) / width - 1);
        });
        figure.addEventListener('pointerleave', () => mouse.matches && tilt(0, 0));

        function scrolled() {
            if (mouse.matches) {
                return;
            }
            const { top, height } = figure.getBoundingClientRect();
            // 1 as it comes up from the foot of the screen, 0 in the middle, -1 as it leaves
            const from = (top + height / 2 - innerHeight / 2) / ((innerHeight + height) / 2);
            if (Math.abs(from) <= 1) {
                tilt(from, from * side);
            }
        }
        addEventListener('scroll', scrolled, { passive: true });
        scrolled();
    });
})();

// The swing's figure, playing over its picture while it's on screen. With reduced motion, or if
// the phone won't play it by itself (saving power, say), it waits for Play.
(function () {
    const [swing, button] = [
        document.getElementById('swing'),
        document.getElementById('swing-button'),
    ];
    const video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'none' });
    video.setAttribute('aria-hidden', 'true');
    // Past the service worker, which doesn't keep it
    video.src = '/sales/swing.mp4?ngsw-bypass';
    let wanted = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let onScreen = false;

    const label = () => (button.textContent = wanted ? 'Pause' : 'Play');
    function update() {
        label();
        if (!wanted || !onScreen) {
            video.pause();
            return;
        }
        video.play().catch((error) => {
            // Scrolled away as it started is no refusal
            if (error.name !== 'AbortError') {
                wanted = false;
                label();
            }
        });
    }

    video.addEventListener('playing', () => video.classList.add('swing__playing'));
    button.setAttribute('aria-describedby', 'bell-title');
    button.hidden = false;
    button.addEventListener('click', () => {
        wanted = !wanted;
        update();
    });
    swing.insertBefore(video, button);
    label();
    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        update();
    }).observe(swing);
})();

// Counts the visit and how quick the page is, as the app does (src/app/analytics.ts): only on
// the site itself, with nothing in the address but where the visit came from.
(function () {
    if (!/(^|\.)loopworkouts\.com$/.test(location.hostname)) {
        return;
    }
    const beforeSend = (event) => {
        const address = new URL(event.url);
        address.hash = '';
        for (const key of [...address.searchParams.keys()]) {
            if (!/^(ref|utm_\w+)$/.test(key)) {
                address.searchParams.delete(key);
            }
        }
        return { ...event, url: address.href };
    };
    for (const [queue, path] of [
        ['va', 'insights'],
        ['si', 'speed-insights'],
    ]) {
        window[queue] = (...params) => (window[`${queue}q`] ??= []).push(params);
        window[queue]('beforeSend', beforeSend);
        const script = document.createElement('script');
        script.src = `/_vercel/${path}/script.js`;
        script.defer = true;
        if (queue === 'si') {
            script.dataset.route = '/';
        }
        document.head.append(script);
    }
})();
