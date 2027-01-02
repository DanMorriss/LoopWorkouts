import { afterNextRender, DestroyRef, ElementRef, inject, Signal, signal } from '@angular/core';
import { prefersReducedMotion } from './reduced-motion';

/**
 * Whether the component has been on screen yet, for what moves into place the first time it's
 * seen: true once `threshold` of it (0 to 1) has been, and from the start with reduced motion.
 * Call it in a component's injection context.
 */
export function injectSeen(threshold: number): Signal<boolean> {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const seen = signal(prefersReducedMotion());
    afterNextRender(() => {
        if (seen()) {
            return;
        }
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    seen.set(true);
                    observer.disconnect();
                }
            },
            { threshold }
        );
        observer.observe(host);
        destroyRef.onDestroy(() => observer.disconnect());
    });
    return seen.asReadonly();
}
