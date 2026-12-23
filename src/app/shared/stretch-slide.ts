import { springCurve } from './spring';

/** How far its trailing edge sets off behind its leading one, in seconds. */
const LAG = 0.025;
/** The most it stretches and squashes, as a share of its length, however far it goes. */
const MOST_STRETCH = 0.35;
const MOST_SQUASH = 0.18;
/** How much of a change in its length its thickness makes up for, as something soft does. */
const THICKNESS_SHARE = 0.35;
const FRAME = 1 / 60;

/**
 * Slides something soft from one place to another, as a switch's knob or a picker's highlight
 * goes: its leading edge sets off first, so it stretches; the rest catches up, so it's itself
 * again as it travels; and its trailing edge runs on a little as the leading one stops, so it
 * squashes against the end and springs back to its own shape.
 *
 * Each edge is on its own spring. The keyframes are transforms from where it ends (`to`), so
 * its styles say where it rests, and `transform-origin` must be `0 0`. `velocity` is how fast
 * a finger let go of it, in px/s. Null if it isn't going anywhere.
 */
export function stretchSlide(
    from: DOMRect,
    to: DOMRect,
    velocity = 0
): { keyframes: Keyframe[]; duration: number } | null {
    const dx = from.x + from.width / 2 - (to.x + to.width / 2);
    const dy = from.y + from.height / 2 - (to.y + to.height / 2);
    if (Math.hypot(dx, dy) < 0.5 || !to.width || !to.height) {
        return null;
    }
    // Along the row, or down the list a picker is at the largest text sizes
    const across = Math.abs(dx) >= Math.abs(dy);
    const [startFrom, startTo] = across ? [from.left, to.left] : [from.top, to.top];
    const [endFrom, endTo] = across ? [from.right, to.right] : [from.bottom, to.bottom];
    const length = across ? to.width : to.height;
    const breadth = across ? to.height : to.width;
    // By no more than its shorter side would, so a wide highlight going down a list doesn't bulge
    const give = (THICKNESS_SHARE * Math.min(length, breadth)) / breadth;
    const forwards = (across ? dx : dy) < 0;
    const [leadFrom, leadTo] = forwards ? [endFrom, endTo] : [startFrom, startTo];
    const [trailFrom, trailTo] = forwards ? [startFrom, startTo] : [endFrom, endTo];

    const speed = velocity / -(across ? dx : dy);
    const lead = springCurve(0.25, { velocity: speed });
    const trail = springCurve(0.36, { velocity: speed, dampingRatio: 0.6 });
    const duration = Math.max(lead.settledAt, trail.settledAt + LAG);
    const frames = Math.ceil(duration / FRAME);

    const keyframes = Array.from({ length: frames + 1 }, (_, i): Keyframe => {
        if (i === frames) {
            return { transform: 'translate(0px, 0%) scale(1, 1)' };
        }
        const t = (duration * i) / frames;
        // Stopped by the end, however hard it was thrown
        const leadAt = leadFrom + (leadTo - leadFrom) * Math.min(1, lead.progress(t));
        const trailAt = trailFrom + (trailTo - trailFrom) * (t > LAG ? trail.progress(t - LAG) : 0);
        const along = 1 + eased((forwards ? leadAt - trailAt : trailAt - leadAt) / length - 1);
        const thick = 1 - (along - 1) * give;
        // Placed by its leading edge, so it never pokes out past the end
        const offset = (forwards ? leadAt - along * length : leadAt) - startTo;
        // Its thickness changes about its middle
        const aside = ((1 - thick) * 50).toFixed(3);
        return {
            transform: across
                ? `translate(${offset.toFixed(3)}px, ${aside}%) scale(${along.toFixed(4)}, ${thick.toFixed(4)})`
                : `translate(${aside}%, ${offset.toFixed(3)}px) scale(${thick.toFixed(4)}, ${along.toFixed(4)})`,
        };
    });
    return { keyframes, duration: duration * 1000 };
}

/** The change in its length, giving less the nearer it is to the most it changes. */
function eased(change: number): number {
    const most = change > 0 ? MOST_STRETCH : MOST_SQUASH;
    return most * Math.tanh(change / most);
}

/**
 * The same for a named part of a view transition, in place of the browser's own slide between
 * the two. Call it once the transition is ready.
 */
export function stretchTransitionPart(name: string, from: DOMRect, to: DOMRect) {
    const slide = stretchSlide(from, to);
    if (!slide) {
        return;
    }
    const pseudoElement = `::view-transition-group(${name})`;
    for (const animation of document.getAnimations()) {
        const effect = animation.effect;
        if (effect instanceof KeyframeEffect && effect.pseudoElement === pseudoElement) {
            animation.cancel();
        }
    }
    document.documentElement.animate(slide.keyframes, {
        duration: slide.duration,
        pseudoElement,
        // On top of the transform that puts it in its place
        composite: 'add',
    });
}
