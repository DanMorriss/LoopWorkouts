import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StretchSlideDirective } from './stretch-slide.directive';
import { fakeReducedMotion } from './testing/fake-reduced-motion';

@Component({
    imports: [StretchSlideDirective],
    template: `<span class="thumb" [appStretchSlide]="at()"></span>`,
    styles: `
        .thumb {
            position: absolute;
            left: 0;
            width: 50px;
            height: 20px;
            translate: calc(var(--slide-at) * 50px);
        }
    `,
})
class HostComponent {
    at = signal(1);
}

describe('StretchSlideDirective', () => {
    let fixture: ComponentFixture<HostComponent>;
    const thumb = () => fixture.nativeElement.querySelector('.thumb') as HTMLElement;
    const left = () => thumb().getBoundingClientRect().left;

    function create() {
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
    }
    function move(at: number) {
        fixture.componentInstance.at.set(at);
        fixture.detectChanges();
    }

    it('is in its place from the start, without sliding there', () => {
        create();
        expect(thumb().getAnimations()).toEqual([]);
        expect(left()).toBeCloseTo(50);
    });

    it('slides from where it was, and lands in its new place', () => {
        create();
        move(2);
        const [slide] = thumb().getAnimations();
        slide.pause();
        slide.currentTime = 0;
        expect(left()).toBeCloseTo(50);

        slide.finish();
        expect(left()).toBeCloseTo(100);
    });

    it('turns round from wherever it has got to', () => {
        create();
        move(2);
        const [slide] = thumb().getAnimations();
        slide.pause();
        slide.currentTime = 100;
        const box = thumb().getBoundingClientRect();
        const middle = box.left + box.width / 2;

        move(0);
        const slides = thumb().getAnimations();
        expect(slides.length).toBe(1);
        slides[0].pause();
        slides[0].currentTime = 0;
        const now = thumb().getBoundingClientRect();
        expect(Math.abs(now.left + now.width / 2 - middle)).toBeLessThan(2);
    });

    it('is there at once with reduced motion', () => {
        fakeReducedMotion(true);
        create();
        move(2);
        expect(thumb().getAnimations()).toEqual([]);
        expect(left()).toBeCloseTo(100);
    });
});
