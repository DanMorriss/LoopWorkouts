import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fakeReducedMotion } from '../../testing/fake-reduced-motion';
import { SlideDirective } from '../carousel/carousel.component';
import { SwipeTabsComponent } from './swipe-tabs.component';

@Component({
    imports: [SlideDirective, SwipeTabsComponent],
    template: `
        <div style="height: 300px"></div>
        <!-- The bars set to take the whole screen, so its parts aren't made to fill it -->
        <app-swipe-tabs
            label="Parts"
            [(chosen)]="chosen"
            [fitted]="fitted()"
            style="--bars-height: 100vh"
        >
            <ng-template appSlide="One"><div style="height: 100px">First</div></ng-template>
            <ng-template appSlide="Two"><div style="height: 200px">Second</div></ng-template>
            <ng-template appSlide="Long">
                <div style="height: 4000px"><button>In it</button></div>
            </ng-template>
        </app-swipe-tabs>
    `,
})
class HostComponent {
    readonly chosen = signal(0);
    readonly fitted = signal(false);
}

describe('SwipeTabsComponent', () => {
    let fixture: ComponentFixture<HostComponent>;

    beforeEach(() => fakeReducedMotion(true));
    afterEach(() => {
        fixture.destroy();
        vi.restoreAllMocks();
        window.scrollTo(0, 0);
    });

    async function create(chosen = 0, fitted = false) {
        fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.chosen.set(chosen);
        fixture.componentInstance.fitted.set(fitted);
        document.body.append(fixture.nativeElement);
        fixture.autoDetectChanges();
        await fixture.whenStable();
    }

    const all = (selector: string) =>
        Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(selector));
    const tabs = () => all('[role="tab"]');
    const parts = () => all('[role="tabpanel"]');
    const track = () => all('.swipe-tabs__track')[0];
    const inReach = () => parts().map((part) => !part.inert);
    /** The part showing in the track. */
    const showing = () => Math.round(track().scrollLeft / track().clientWidth);
    /** Scrolls the track as a finger does, and lets it rest. */
    const swipeTo = (index: number) => {
        track().dispatchEvent(new Event('touchstart'));
        track().scrollTo({ left: parts()[index].offsetLeft, behavior: 'instant' });
    };

    it('shows the part of the tab tapped, and puts the rest out of reach', async () => {
        await create();
        expect(tabs().map((tab) => tab.textContent!.trim())).toEqual(['One', 'Two', 'Long']);
        expect(inReach()).toEqual([true, false, false]);
        expect(parts()[0].getAttribute('aria-labelledby')).toBe(tabs()[0].id);
        const short = track().offsetHeight;

        tabs()[1].click();
        await fixture.whenStable();
        expect(fixture.componentInstance.chosen()).toBe(1);
        expect(inReach()).toEqual([false, true, false]);
        expect(showing()).toBe(1);
        // As tall as the part showing
        expect(track().offsetHeight).toBe(short + 100);
    });

    it('opens on the tab it is given', async () => {
        await create(2);
        expect(showing()).toBe(2);
        expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
    });

    it('goes between tabs by the arrow keys, Home and End, focus going with them', async () => {
        await create();
        tabs()[0].focus();
        for (const [key, index] of [
            ['ArrowRight', 1],
            ['End', 2],
            ['ArrowLeft', 1],
            ['Home', 0],
        ] as const) {
            document.activeElement!.dispatchEvent(
                new KeyboardEvent('keydown', { key, bubbles: true })
            );
            await fixture.whenStable();
            expect(document.activeElement).toBe(tabs()[index]);
            expect(tabs().map((tab) => tab.tabIndex)).toEqual(
                [0, 1, 2].map((i) => (i === index ? 0 : -1))
            );
        }
    });

    it('chooses the part swiped to once it rests, its tab taking focus from what has gone', async () => {
        await create(2);
        all('button').at(-1)!.focus();

        swipeTo(1);
        // Lit as it comes into view, before it's chosen
        await vi.waitFor(() => expect(tabs()[1].className).toContain('--lit'));
        expect(fixture.componentInstance.chosen()).toBe(2);

        await vi.waitFor(() => expect(fixture.componentInstance.chosen()).toBe(1));
        expect(document.activeElement).toBe(tabs()[1]);
    });

    it('starts the part swiped to at its top, from far down a long one, without it moving', async () => {
        await create(2);
        window.scrollTo(0, 2500);
        await new Promise(requestAnimationFrame);

        swipeTo(1);
        await vi.waitFor(() => expect(parts()[1].style.translate).not.toBe(''));
        const seen = parts()[1].getBoundingClientRect().top;

        await vi.waitFor(() => expect(fixture.componentInstance.chosen()).toBe(1));
        await fixture.whenStable();
        expect(parts()[1].style.translate).toBe('');
        expect(window.scrollY).toBeLessThan(400);
        expect(Math.abs(parts()[1].getBoundingClientRect().top - seen)).toBeLessThan(2);
        // Under the tabs, which stay on screen
        expect(seen).toBeGreaterThanOrEqual(tabs()[1].getBoundingClientRect().bottom);
    });

    it('stays put among other things on a page, its parts as tall as each other', async () => {
        await create(2, true);
        const height = track().offsetHeight;
        window.scrollTo(0, 2500);
        await new Promise(requestAnimationFrame);

        swipeTo(1);
        await vi.waitFor(() => expect(fixture.componentInstance.chosen()).toBe(1));
        await fixture.whenStable();
        expect(window.scrollY).toBe(2500);
        expect(track().offsetHeight).toBe(height);
    });
});
