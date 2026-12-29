import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { TOUR_KEY } from '../../models/tours-seen';
import { TourService } from '../../tour/tour.service';
import { NAME_ASKED_KEY } from '../../welcome/welcome-first';
import { NameOfferComponent } from './name-offer.component';

@Component({
    imports: [NameOfferComponent],
    template: `<h2 id="home-title" tabindex="-1">Good evening</h2>
        <app-name-offer />`,
})
class Host {}

describe('NameOfferComponent (NAV-4)', () => {
    let fixture: ComponentFixture<Host>;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem(TOUR_KEY, 'seen');
    });
    afterEach(() => {
        fixture?.destroy();
        localStorage.clear();
    });

    function create() {
        fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
    }
    /** Today, the next time the app's opened. */
    function reopen() {
        fixture.destroy();
        TestBed.resetTestingModule();
        create();
    }
    const el = () => fixture.nativeElement as HTMLElement;
    const box = () => el().querySelector<HTMLInputElement>('input');
    async function press(name: string) {
        [...el().querySelectorAll<HTMLButtonElement>('button')]
            .find((b) => b.textContent!.trim() === name)!
            .click();
        fixture.detectChanges();
        await fixture.whenStable();
    }

    it('keeps the name typed, trimmed, and goes, with focus on the greeting', async () => {
        create();
        box()!.value = '  Sam ';

        await press('Save');

        expect(TestBed.inject(SettingsStore).name()).toBe('Sam');
        expect(box()).toBeNull();
        expect(document.activeElement?.id).toBe('home-title');
    });

    it('with nothing typed, Save goes to the box and asks still', async () => {
        create();
        box()!.value = '  ';

        await press('Save');

        expect(document.activeElement).toBe(box());
        expect(TestBed.inject(SettingsStore).hasProfile()).toBe(false);
    });

    it('goes for good with Not now, with focus on the greeting', async () => {
        create();

        await press('Not now');

        expect(box()).toBeNull();
        expect(document.activeElement?.id).toBe('home-title');
        reopen();
        expect(box()).toBeNull();
    });

    it("doesn't ask with a name already, and goes if one syncs", () => {
        create();
        expect(box()).not.toBeNull();

        TestBed.inject(SettingsStore).update({ name: 'Sam' });
        fixture.detectChanges();
        expect(box()).toBeNull();

        reopen();
        expect(box()).toBeNull();
    });

    it("doesn't ask once the setup has, now or before it left a note of it", () => {
        localStorage.setItem(NAME_ASKED_KEY, 'asked');
        create();
        expect(box()).toBeNull();

        localStorage.removeItem(NAME_ASKED_KEY);
        localStorage.setItem('settings', JSON.stringify({ trainAt: 'home' }));
        reopen();
        expect(box()).toBeNull();
    });

    it("waits for the tour's offer to go, until Today's next opened", () => {
        localStorage.removeItem(TOUR_KEY);
        create();
        expect(box()).toBeNull();

        TestBed.inject(TourService).stopOffering();
        fixture.detectChanges();
        expect(box()).toBeNull();

        reopen();
        expect(box()).not.toBeNull();
    });
});
