import { prefersReducedMotion } from '../../shared/reduced-motion';
import { criticallyDampedSpring } from '../../shared/spring';

/** Names the slides this starts, so pressing again mid-slide can take over from them. */
const SLIDE = 'disclosure';

/** Apple's spring for moving something about, as lists close up: no bounce, a 0.4s response. */
const glide = criticallyDampedSpring(0.4);

/** Disclosures part-way through closing, which a press opens again. */
const closing = new WeakSet<HTMLDetailsElement>();

/**
 * Opens or closes a `<details>` with its content growing from nothing, or shrinking back, on
 * the app's spring, so what's below slides down or up rather than jumping. Call it from its
 * summary's click, which it takes over. Pressed again mid-slide, it turns round from where it
 * is. With reduced motion it leaves the click alone, so it opens and closes at once.
 */
export function toggleSmoothly(event: Event, details: HTMLDetailsElement, content: HTMLElement) {
    if (prefersReducedMotion()) {
        return;
    }
    event.preventDefault();
    const from = details.open ? content.getBoundingClientRect().height : 0;
    content
        .getAnimations()
        .filter((animation) => animation.id === SLIDE)
        .forEach((animation) => animation.cancel());

    const opening = !details.open || closing.has(details);
    closing.delete(details);
    if (opening) {
        details.open = true;
    } else {
        closing.add(details);
    }
    const to = opening ? content.getBoundingClientRect().height : 0;

    content.style.overflow = 'hidden';
    const slide = content.animate(
        [
            { height: `${from}px`, opacity: opening && from === 0 ? 0 : 1 },
            { height: `${to}px`, opacity: opening ? 1 : 0 },
        ],
        { id: SLIDE, duration: glide.duration, easing: glide.easing }
    );
    slide.finished
        .then(() => {
            content.style.overflow = '';
            if (closing.has(details)) {
                closing.delete(details);
                details.open = false;
            }
        })
        // Taken over by another press, which carries on from here
        .catch(() => undefined);
}
