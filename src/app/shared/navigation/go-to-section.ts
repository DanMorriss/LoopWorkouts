import { prefersReducedMotion } from '../reduced-motion';

/**
 * Brings the element with `id` (a section's heading, focusable) to the top of the screen and
 * focuses it, so a screen reader carries on from there: gliding there, unless motion is
 * reduced or `glide` is false (e.g. opening a page at a section). Whether it was there.
 */
export function goToSection(document: Document, id: string, glide = true): boolean {
    const target = document.getElementById(id);
    target?.scrollIntoView({
        behavior: glide && !prefersReducedMotion() ? 'smooth' : 'instant',
        block: 'start',
    });
    target?.focus({ preventScroll: true });
    return !!target;
}

/**
 * Whether a link's click is a plain one, for the app to follow itself, rather than one that
 * opens it elsewhere (a modifier key for a new tab or window, or a middle click), which is
 * left to the browser and the link's href.
 */
export function isPlainClick(event: MouseEvent): boolean {
    return !(
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
    );
}
