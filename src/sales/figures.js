// The app's own 3D figures, for the parts of the page run by the scroll (session.js and
// figure-lists.js), drawn by the app's worker (figure.worker.ts). Their poses are worked out by
// tools/sales-content.mjs.
const figures = (function () {
    const POSES_A_SECOND = 30;
    let worker = null;
    let all = null;
    /** Where the picture on its way is to go, and whose it is, if there's one. */
    let drawing = null;
    /** The exercise each canvas is to show now. */
    const wanted = new Map();
    /** The figures made so far, by exercise: each one's number in the worker. */
    const made = new Map();

    function clear(canvas) {
        delete canvas.dataset.shows;
        canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }

    function drawn(picture) {
        const { canvas, shows } = drawing;
        drawing = null;
        // Not one that's come too late, for an exercise scrolled past
        if (picture && wanted.get(canvas) === shows) {
            clear(canvas);
            canvas.dataset.shows = shows;
            canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
        }
        picture?.close();
    }

    function start() {
        if (worker || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
            return;
        }
        worker = new Worker(document.documentElement.dataset.figureWorker, { type: 'module' });
        worker.onmessage = async ({ data }) => {
            if (data.type === 'started' && data.canDraw) {
                all = await fetch('/sales/figures.json').then((answer) => answer.json());
            } else if (data.type === 'drawn') {
                drawn(data.picture);
            }
        };
        // One that couldn't be drawn doesn't hold up the next
        worker.onerror = () => (drawing = null);
        worker.postMessage({ type: 'start' });
    }

    /** Makes an exercise's figure, if it isn't already. */
    function make(shows) {
        if (!shows || made.has(shows)) {
            return;
        }
        const style = getComputedStyle(document.documentElement);
        const css = (token) => style.getPropertyValue(token).trim();
        const { motion, main, supporting } = all[shows];
        made.set(shows, made.size + 1);
        worker.postMessage({
            type: 'make',
            id: made.get(shows),
            motion,
            figure: 'male',
            look: {
                main,
                supporting,
                colors: {
                    main: css('--muscle-main'),
                    supporting: css('--muscle-supporting'),
                    idle: css('--muscle-idle'),
                    other: css('--muscle-other'),
                    outline: css('--muscle-outline'),
                    page: css('--page-bg'),
                    metal: css('--text-muted'),
                },
            },
        });
    }

    /**
     * Draws `shows` on a canvas, as it is so many milliseconds in, turned `yaw` degrees, and has
     * `next` ready before it's needed. One picture at a time: one asked for while another's on
     * its way isn't drawn, as the next frame asks again.
     */
    function draw(canvas, { shows, next, moved, yaw }) {
        wanted.set(canvas, shows);
        // Nothing, rather than the last exercise's, until this one's is drawn
        if (canvas.dataset.shows && canvas.dataset.shows !== shows) {
            clear(canvas);
        }
        if (!all) {
            return;
        }
        make(shows);
        make(next);
        // Nor one whose scene isn't there, as two are on the screen while one takes the other's
        // place, and it would keep the other waiting
        if (drawing || getComputedStyle(canvas.parentElement).opacity === '0') {
            return;
        }
        const sharp = Math.min(devicePixelRatio || 1, 2);
        const width = Math.round(canvas.clientWidth * sharp);
        const height = Math.round(canvas.clientHeight * sharp);
        if (canvas.width !== width || canvas.height !== height) {
            Object.assign(canvas, { width, height });
        }
        const { poses } = all[shows];
        drawing = { canvas, shows };
        worker.postMessage({
            type: 'draw',
            id: made.get(shows),
            request: 1,
            pose: poses[Math.floor((moved / 1000) * POSES_A_SECOND) % poses.length],
            yaw,
            width,
            height,
        });
    }

    /**
     * Calls `frame` with the time, and how far through `section` it's scrolled (0 as it's held
     * still, to 1 as it's let go), for each frame it's on screen. The figures are fetched a few
     * screens before, and not at all by anyone who stops short of them.
     */
    function run(section, frame) {
        let onScreen = false;
        function each(now) {
            const { top, height } = section.getBoundingClientRect();
            frame(now, Math.min(Math.max(-top / (height - innerHeight), 0), 1));
            if (onScreen) {
                requestAnimationFrame(each);
            }
        }
        new IntersectionObserver(([entry]) => {
            const was = onScreen;
            onScreen = entry.isIntersecting;
            if (onScreen && !was) {
                requestAnimationFrame(each);
            }
        }).observe(section);
        const near = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    near.disconnect();
                    start();
                }
            },
            { rootMargin: '300% 0px' }
        );
        near.observe(section);
    }

    /** From 0 to 1, slowing as it gets there, as `share` goes from `from` to `to`. */
    const eased = (share, from, to) =>
        1 - (1 - Math.min(Math.max((share - from) / (to - from), 0), 1)) ** 3;

    return { draw, eased, run };
})();
