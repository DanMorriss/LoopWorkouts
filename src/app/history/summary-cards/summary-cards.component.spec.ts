import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fakeReducedMotion } from '../../shared/testing/fake-reduced-motion';
import { SummaryCard, SummaryCardsComponent } from './summary-cards.component';

describe('SummaryCardsComponent (PRG-13)', () => {
    let fixture: ComponentFixture<SummaryCardsComponent>;
    let spacer: HTMLElement;

    afterEach(() => {
        spacer?.remove();
        fixture.destroy();
        vi.restoreAllMocks();
    });

    function create(reduced: boolean, cards: SummaryCard[]) {
        fakeReducedMotion(reduced);
        // Out of view, under a screen and more of nothing
        spacer = document.createElement('div');
        spacer.style.height = '3000px';
        document.body.prepend(spacer);
        fixture = TestBed.createComponent(SummaryCardsComponent);
        fixture.componentRef.setInput('label', 'Totals');
        fixture.componentRef.setInput('cards', cards);
        fixture.detectChanges();
    }

    const el = (): HTMLElement => fixture.nativeElement;
    /** Where each digit's strip is: its digit on the second time round, or 0 waiting. */
    const at = () =>
        [...el().querySelectorAll<HTMLElement>('.rolling__digits')].map((digits) =>
            Number(digits.style.getPropertyValue('--at'))
        );
    const heard = () => [...el().querySelectorAll('.sr-only')].map((text) => text.textContent);

    it('rolls to the number once in view, and on to the next', async () => {
        create(false, [{ label: 'Weight lifted', count: 1680, text: '1,680 kg' }]);
        await new Promise((done) => setTimeout(done, 100));
        fixture.detectChanges();
        expect(at()).toEqual([0, 0, 0, 0]);
        expect(heard()).toEqual(['1,680 kg']);

        el().scrollIntoView();
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(at()).toEqual([11, 16, 18, 10]);
        });

        fixture.componentRef.setInput('cards', [{ label: 'Reps', count: 42 }]);
        fixture.detectChanges();
        expect(at()).toEqual([14, 12]);
        expect(heard()).toEqual(['42']);
    });

    it('is at the number from the start with reduced motion', () => {
        create(true, [{ label: 'Reps', count: 42 }]);
        expect(at()).toEqual([14, 12]);
        const digits = el().querySelector('.rolling__digits')!;
        // The fake doesn't reach the styles, so skip to the end: 14 of its 20 digits up
        digits.getAnimations().forEach((animation) => animation.finish());
        expect(getComputedStyle(digits).translate).toBe('0px -70%');
    });
});
