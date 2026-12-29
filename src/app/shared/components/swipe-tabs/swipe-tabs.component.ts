import { NgTemplateOutlet } from '@angular/common';
import {
    afterRenderEffect,
    Component,
    contentChildren,
    DestroyRef,
    ElementRef,
    inject,
    input,
    linkedSignal,
    model,
    signal,
    untracked,
    viewChild,
    viewChildren,
} from '@angular/core';
import { chartKeyMove } from '../../chart-keys';
import { HapticFeedback } from '../../native/haptic-feedback.service';
import { injectPrefersReducedMotion } from '../../reduced-motion';
import { StretchSlideDirective } from '../../stretch-slide.directive';
import { SlideDirective } from '../carousel/carousel.component';

/** How long without scrolling (ms) means a swipe has come to rest. */
const RESTED = 100;
/** The height of the bar at the top of every page (px), which the pages stay clear of. */
const TOP_BAR = 48;

let nextId = 0;

/**
 * Tabs over a page, each a part of it: tapped, or swiped between with the browser's own
 * scrolling, the highlight sliding along with it. Each part is `<ng-template appSlide="Time">`,
 * named for its tab. The tabs stay at the top as the page scrolls.
 *
 * Every part is drawn, and the page is as tall as the chosen one: the rest have no height, and
 * are inert. The page scrolls, not the parts, so from far down a long one, the part swiped in is
 * moved down to where the page is, and once it's in place the page goes up to it, so it starts at
 * its top without anything seen to jump.
 */
@Component({
    selector: 'app-swipe-tabs',
    imports: [NgTemplateOutlet, StretchSlideDirective],
    templateUrl: './swipe-tabs.component.html',
    styleUrl: './swipe-tabs.component.scss',
})
export class SwipeTabsComponent {
    /** What the tabs are for, e.g. "Progress". */
    readonly label = input.required<string>();
    /** The chosen tab. */
    readonly chosen = model(0);
    /** Whether swiping right on the first tab is left to the page, to go back (`appSwipeBack`). */
    readonly backFromFirst = input(false);
    /**
     * Among other things on a page, rather than most of it: the parts are as tall as the tallest,
     * so what's under them stays put, and the tabs and the page don't move with them.
     */
    readonly fitted = input(false);

    protected readonly parts = contentChildren(SlideDirective);
    protected readonly id = `swipe-tabs-${nextId++}`;

    private readonly tabs = viewChild.required<ElementRef<HTMLElement>>('tabs');
    private readonly tabButtons = viewChildren<ElementRef<HTMLElement>>('tab');
    private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
    private readonly pages = viewChildren<ElementRef<HTMLElement>>('page');
    private readonly reducedMotion = injectPrefersReducedMotion();
    private readonly haptics = inject(HapticFeedback);

    /** The tab lit: the chosen one, or mid-swipe the one most in view. */
    protected readonly lit = linkedSignal(() => this.chosen());

    /** How far down (px) the parts either side are moved during a swipe, to where the page is. */
    private readonly lowered = signal(0);
    /** The part a tap is leaving, and how far up (px), as the page has gone up under it. */
    private readonly leaving = signal({ index: -1, by: 0 });
    /** The least height the parts have (px), so the page can be scrolled to the top of a short one. */
    protected readonly room = signal<number | null>(null);

    /** Going to the tab that was tapped, rather than following a finger. */
    private gliding = false;
    private placed = false;
    /** Where the page goes once the tab chosen is drawn, if it was scrolled past its top. */
    private scrollTo: number | null = null;
    private resting?: ReturnType<typeof setTimeout>;

    constructor() {
        inject(DestroyRef).onDestroy(() => clearTimeout(this.resting));
        // In the write phase, so it's there before anything in it is scrolled to
        afterRenderEffect({
            write: () => {
                const chosen = this.chosen();
                untracked(() => this.goTo(chosen));
            },
        });
    }

    /** How far part `index` is moved down (px). */
    protected shiftOf(index: number): number {
        const leaving = this.leaving();
        if (index === leaving.index) {
            return -leaving.by;
        }
        return index === this.chosen() ? 0 : this.lowered();
    }

    protected choose(index: number) {
        if (index === this.chosen()) {
            return;
        }
        this.haptics.tap();
        const by = this.pastTop();
        this.leaving.set({ index: this.chosen(), by });
        this.commit(index, by);
    }

    protected onKeydown(event: KeyboardEvent) {
        const moved = chartKeyMove(event.key, this.chosen(), this.parts().length);
        if (moved !== null) {
            event.preventDefault();
            this.choose(moved);
            this.tabButtons()[moved].nativeElement.focus({ preventScroll: true });
        }
    }

    /** A finger on the parts takes over from a tab's glide. */
    protected takeOver() {
        this.gliding = false;
    }

    protected onScroll() {
        clearTimeout(this.resting);
        this.resting = setTimeout(() => this.rest(), RESTED);
        if (this.gliding) {
            return;
        }
        this.lowered.set(this.pastTop());
        const nearest = this.nearest();
        if (nearest !== this.lit()) {
            this.lit.set(nearest);
            this.haptics.tap();
        }
    }

    /** The scrolling has stopped: on a part, or with a finger still holding it between two. */
    private rest() {
        const nearest = this.gliding ? this.chosen() : this.nearest();
        if (!this.isAt(nearest)) {
            // A glide cut short is finished; a finger isn't hurried
            if (this.gliding) {
                this.jumpTo(nearest);
            }
            return;
        }
        this.gliding = false;
        this.leaving.set({ index: -1, by: 0 });
        const leaving = this.chosen();
        if (nearest !== leaving) {
            // What had focus is about to be out of reach, so its tab has it
            if (this.pages()[leaving].nativeElement.contains(document.activeElement)) {
                this.tabButtons()[nearest].nativeElement.focus({ preventScroll: true });
            }
            this.commit(nearest, this.pastTop());
        }
        this.lowered.set(0);
    }

    /** Chooses a tab, the page having been scrolled `by` px past the top of the parts. */
    private commit(index: number, by: number) {
        this.scrollTo = by > 0 ? window.scrollY - by : null;
        this.room.set(by > 0 ? window.innerHeight - this.top() : null);
        this.chosen.set(index);
    }

    /** Takes the track to a part: at once to start with, gliding after that. */
    private goTo(index: number) {
        const first = !this.placed;
        this.placed = true;
        if (this.scrollTo !== null) {
            window.scrollTo({ top: this.scrollTo, behavior: 'instant' });
            this.scrollTo = null;
        }
        if (this.isAt(index)) {
            return;
        }
        if (first || this.reducedMotion()) {
            this.jumpTo(index);
            return;
        }
        this.gliding = true;
        this.track().nativeElement.scrollTo({ left: this.leftOf(index), behavior: 'smooth' });
    }

    private jumpTo(index: number) {
        // Its scroll event is still to come, and isn't a finger's
        this.gliding = true;
        this.track().nativeElement.scrollTo({ left: this.leftOf(index), behavior: 'instant' });
    }

    private leftOf(index: number): number {
        return this.pages()[index]?.nativeElement.offsetLeft ?? 0;
    }

    private isAt(index: number): boolean {
        return Math.abs(this.leftOf(index) - this.track().nativeElement.scrollLeft) < 2;
    }

    private nearest(): number {
        const left = this.track().nativeElement.scrollLeft;
        const away = this.pages().map((page) => Math.abs(page.nativeElement.offsetLeft - left));
        return away.indexOf(Math.min(...away));
    }

    /** Where the parts can be seen from (px down the screen): under the tabs, or the top bar. */
    private top(): number {
        return Math.max(TOP_BAR, this.tabs().nativeElement.getBoundingClientRect().bottom);
    }

    /** How far the page is scrolled past the top of the parts (px), 0 with it in view. */
    private pastTop(): number {
        if (this.fitted()) {
            return 0;
        }
        const by = this.top() - this.track().nativeElement.getBoundingClientRect().top;
        return by > 1 ? by : 0;
    }
}
