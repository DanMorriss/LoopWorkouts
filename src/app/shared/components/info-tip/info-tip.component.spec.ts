import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { InfoTipComponent } from './info-tip.component';

@Component({
    imports: [InfoTipComponent],
    template: `
        <div style="position: fixed; left: 150px" [style.top.px]="top()">
            <app-info-tip buttonId="it" label="About it">What it is</app-info-tip>
        </div>
    `,
})
class HostComponent {
    readonly top = signal(100);
}

describe('InfoTipComponent', () => {
    async function openAt(top: number) {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.top.set(top);
        await fixture.whenStable();
        const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
        button.click();
        await fixture.whenStable();
        const tip = document.getElementById('it-tip')!;
        expect(tip.classList).toContain('info__tip--open');
        return { button: button.getBoundingClientRect(), tip: tip.getBoundingClientRect() };
    }

    it('opens its tip under the button', async () => {
        const { button, tip } = await openAt(100);
        expect(tip.top).toBeGreaterThanOrEqual(button.bottom);
    });

    it('opens it over the button at the bottom of the screen', async () => {
        const { button, tip } = await openAt(window.innerHeight - 40);
        expect(tip.bottom).toBeLessThanOrEqual(button.top);
    });
});
