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
            detail: '20 kg',
            last: 'Last time: 15 @ 16 kg',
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
            count: '20',
            unit: 'kg',
            detail: 'Kettlebell swing × 15',
            last: 'Up from 16 kg',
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
