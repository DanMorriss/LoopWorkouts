import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MuscleGroup } from '../../../models/exercise';
import { MuscleChipsComponent } from './muscle-chips.component';

@Component({
    imports: [MuscleChipsComponent],
    template: `<app-muscle-chips
        [style.width]="width()"
        [wraps]="wraps()"
        [(selected)]="picked"
    />`,
})
class HostComponent {
    width = signal('240px');
    wraps = signal(false);
    picked = signal<MuscleGroup[]>([]);
}

describe('MuscleChipsComponent', () => {
    let fixture: ComponentFixture<HostComponent>;

    beforeEach(async () => {
        fixture = TestBed.createComponent(HostComponent);
        await fixture.whenStable();
    });
    afterEach(() => fixture.destroy());

    const row = () => fixture.nativeElement.querySelector('.muscle-chips') as HTMLElement;
    const fades = () => ({
        before: row().classList.contains('muscle-chips--more-before'),
        after: row().classList.contains('muscle-chips--more-after'),
    });

    it('picks a muscle and takes it out again', async () => {
        const chest = [...row().querySelectorAll('button')].find(
            (b) => b.textContent?.trim() === 'Chest'
        )!;
        chest.click();
        await fixture.whenStable();
        expect(fixture.componentInstance.picked()).toEqual(['chest']);
        expect(chest.getAttribute('aria-pressed')).toBe('true');

        chest.click();
        await fixture.whenStable();
        expect(fixture.componentInstance.picked()).toEqual([]);
    });

    it('fades the end with more chips past it, and the start once scrolled', async () => {
        await vi.waitFor(() => expect(fades()).toEqual({ before: false, after: true }));

        row().scrollLeft = 40;
        row().dispatchEvent(new Event('scroll'));
        await fixture.whenStable();
        expect(fades()).toEqual({ before: true, after: true });

        row().scrollLeft = row().scrollWidth;
        row().dispatchEvent(new Event('scroll'));
        await fixture.whenStable();
        expect(fades()).toEqual({ before: true, after: false });
    });

    it('wraps with every chip in sight, neither end fading', async () => {
        fixture.componentInstance.wraps.set(true);
        await fixture.whenStable();

        await vi.waitFor(() => expect(fades()).toEqual({ before: false, after: false }));
        const right = row().getBoundingClientRect().right;
        for (const chip of row().querySelectorAll('button')) {
            expect(chip.getBoundingClientRect().right).toBeLessThanOrEqual(right);
        }
    });

    it('fades neither end once every chip fits', async () => {
        await vi.waitFor(() => expect(fades().after).toBe(true));

        fixture.componentInstance.width.set('3000px');
        await vi.waitFor(() => expect(fades()).toEqual({ before: false, after: false }));
    });
});
