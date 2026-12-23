import { Directive, effect, ElementRef, inject, input } from '@angular/core';
import { prefersReducedMotion } from './reduced-motion';
import { stretchSlide } from './stretch-slide';

/**
 * On the part of a control that slides between its options: a switch's knob, a picker's
 * highlight (`.segmented__thumb`) or the tab bar's. Give it the index of the option it's at,
 * which it sets as --slide-at for the styles to place it by (with `translate`, not
 * `transform`). When that changes it slides there, stretching as it sets off and squashing as
 * it lands (see `stretchSlide`), from wherever it is on screen. With reduced motion it's there
 * at once.
 */
@Directive({
    selector: '[appStretchSlide]',
    host: { style: 'transform-origin: 0 0' },
})
export class StretchSlideDirective {
    readonly at = input.required<number>({ alias: 'appStretchSlide' });

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private slide: Animation | null = null;
    private placed = false;
    /** A finger has it, so it goes where it's put until it's let go. */
    private held = false;

    constructor() {
        effect(() => {
            const at = this.at();
            const place = () => this.host.style.setProperty('--slide-at', `${at}`);
            if (this.placed && !this.held) {
                this.slideTo(place);
            } else {
                place();
            }
            this.placed = true;
        });
    }

    /** Stops it where it is, mid-slide, as a finger comes down on it. */
    pause() {
        if (this.slide?.playState === 'running') {
            const at = this.slide.currentTime;
            this.slide.pause();
            // Pausing waits for the next frame, later on a busy phone; this holds it from now
            this.slide.currentTime = at;
        }
    }

    /** Lets it carry on after `pause()`. */
    resume() {
        if (this.slide?.playState === 'paused') {
            this.slide.play();
        }
    }

    /** Holds it `x` px across from its first place, under a finger. */
    hold(x: number) {
        this.held = true;
        this.slide?.cancel();
        this.host.style.translate = `${x}px`;
    }

    /** Lets go of it, to slide to its place, carrying on at the finger's speed (px/s). */
    release(velocity: number) {
        this.held = false;
        this.slideTo(() => (this.host.style.translate = ''), velocity);
    }

    private slideTo(place: () => void, velocity = 0) {
        const from = this.host.getBoundingClientRect();
        this.slide?.cancel();
        this.slide = null;
        place();
        // One that's a part of a view transition is slid by that instead
        const inTransition = (getComputedStyle(this.host).viewTransitionName ?? 'none') !== 'none';
        if (prefersReducedMotion() || inTransition) {
            return;
        }
        const slide = stretchSlide(from, this.host.getBoundingClientRect(), velocity);
        if (slide) {
            this.slide = this.host.animate(slide.keyframes, slide.duration);
        }
    }
}
