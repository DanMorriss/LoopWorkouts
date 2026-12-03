import { afterNextRender, Injector } from '@angular/core';
import { criticallyDampedSpring } from './spring';
import { prefersReducedMotion } from './reduced-motion';

/** Names the slides this starts, so a newer change can stop them. */
const SLIDE = 'layout-change';

/** Apple's spring for moving something about: no bounce, a 0.4s response. */
const glide = criticallyDampedSpring(0.4);

/**
 * Smooths a change to a list, such as a row deleted or put back. Call it before the change,
 * with the elements (under `root`, matching `selector`) that may move; call what it returns
 * once the change has rendered. Those still there slide on the app's spring from where they
 * were to their new places, so the rest of the list closes up (or opens out) rather than
 * jumping; any new ones fade in. A change part-way through another carries on from where
 * everything is on screen.
 *
 * Matches inside other matches (an entry inside a day) move with the one around them, and
 * only slide by however much more they moved themselves. With reduced motion nothing slides,
 * but new ones still fade in. In a component, `changeSmoothly` does the lot.
 */
export function captureLayout(
    root: HTMLElement,
    selector: string,
    options: LayoutOptions = {}
): () => void {
    const key = options.key ?? ((element: Element) => element);
    // Where each is on screen now, mid-slide included
    const before = new Map<unknown, { element: Element; rect: DOMRect }>();
    root.querySelectorAll(notLeaving(selector)).forEach((element) =>
        before.set(key(element), { element, rect: element.getBoundingClientRect() })
    );
    const anchor = options.anchor;
    const anchorWas = anchor?.getBoundingClientRect().top;

    return () => {
        // The page scrolls by however far the anchor moved, so it's where it was on screen
        if (anchor?.isConnected && anchorWas !== undefined) {
            const by = anchor.getBoundingClientRect().top - anchorWas;
            if (Math.abs(by) >= 0.5) {
                window.scrollBy({ top: by, behavior: 'instant' });
            }
        }
        const elements = [...root.querySelectorAll<HTMLElement>(notLeaving(selector))];
        // Stop any slide still going, so each is measured where its new place is
        for (const element of elements) {
            element
                .getAnimations()
                .filter((animation) => animation.id === SLIDE)
                .forEach((animation) => animation.cancel());
        }

        const moved = new Map<Element, { x: number; y: number }>();
        // Drawn afresh somewhere else, such as moved to another list, so flying over the rest
        const redrawn = new Set<Element>();
        for (const element of elements) {
            const { element: wasElement, rect: was } = before.get(key(element)) ?? {};
            const now = element.getBoundingClientRect();
            // Drawn afresh too far away to see it fly, so it leaves where it was, towards its
            // new place, and fades in there
            const far = wasElement !== element && !!was && !(onScreen(was) && onScreen(now));
            if (far) {
                leave(root, wasElement!, was, Math.sign(now.top - was.top));
            }
            if (!was || far) {
                element.animate([{ opacity: 0 }, { opacity: 1 }], {
                    duration: 200,
                    easing: 'ease-out',
                });
                continue;
            }
            moved.set(element, { x: was.left - now.left, y: was.top - now.top });
            if (wasElement !== element) {
                redrawn.add(element);
            }
        }

        if (prefersReducedMotion()) {
            return;
        }
        for (const [element, by] of moved) {
            // The match around it carries it that far already
            const around = element.parentElement?.closest(selector);
            const carried = (around && moved.get(around)) || { x: 0, y: 0 };
            const x = by.x - carried.x;
            const y = by.y - carried.y;
            if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
                continue;
            }
            const over = redrawn.has(element) ? { zIndex: 1 } : {};
            element.animate(
                [
                    { translate: `${x}px ${y}px`, ...over },
                    { translate: '0 0', ...over },
                ],
                {
                    id: SLIDE,
                    duration: glide.duration,
                    easing: glide.easing,
                }
            );
        }
    };
}

/** Marks a copy fading out where something was, which isn't one of the list's own. */
export const LEAVING = 'data-leaving';

/** Each of the selectors, leaving out copies fading out and all in them. */
function notLeaving(selector: string) {
    return selector
        .split(',')
        .map((part) => `${part.trim()}:not([${LEAVING}], [${LEAVING}] *)`)
        .join(', ');
}

/** Whether any of it is on screen. */
function onScreen(rect: DOMRect) {
    return rect.bottom > 0 && rect.top < window.innerHeight;
}

/**
 * A copy of an element no longer there, put in `root`, fading out where it was and, but with
 * reduced motion, drifting a little up (`direction` -1) or down (1), towards where it went.
 * Mostly gone early, as what closes up the gap slides in under it.
 */
function leave(root: HTMLElement, old: Element, rect: DOMRect, direction: number) {
    const copy = old.cloneNode(true) as HTMLElement;
    copy.inert = true;
    copy.setAttribute('aria-hidden', 'true');
    copy.setAttribute(LEAVING, '');
    Object.assign(copy.style, {
        position: 'fixed',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: '0',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '1',
    });
    root.append(copy);
    const drift = prefersReducedMotion()
        ? {}
        : { translate: `0 ${direction * 3}rem`, scale: '0.94' };
    const animation = copy.animate([{ opacity: 1 }, { opacity: 0, ...drift }], {
        duration: 250,
        easing: 'ease-out',
        fill: 'forwards',
    });
    animation.onfinish = animation.oncancel = () => copy.remove();
}

/** How `captureLayout` tells what moved, and what it keeps still. */
export interface LayoutOptions {
    /**
     * What makes two elements the same item, so one drawn afresh in a new place (moved to
     * another list) slides there from where the old one was, over the rest; or, when that's
     * too far to see, fades out where it was and in where it went. By default, the element
     * itself.
     */
    key?: (element: Element) => unknown;
    /**
     * An element kept where it is on screen, the page scrolling to make up for whatever the
     * change added or took away above it, so the place being looked at isn't lost.
     */
    anchor?: Element | null;
}

/**
 * Makes `change` (to a list under `root`) with the elements matching `selector` sliding to
 * their new places once it has rendered, as `captureLayout` describes. Call it from a
 * component, with its injector.
 */
export function changeSmoothly(
    root: HTMLElement,
    selector: string,
    injector: Injector,
    change: () => void,
    options?: LayoutOptions
) {
    const slide = captureLayout(root, selector, options);
    change();
    afterNextRender(slide, { injector });
}
