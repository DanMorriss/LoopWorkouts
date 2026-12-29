import { TestBed } from '@angular/core/testing';
import { CREATE_TOUR_KEY, TOUR_KEY } from '../models/tours-seen';
import { SettingsStore } from '../shared/state/settings-store.service';
import { TourService } from './tour.service';

describe('TourService (NAV-8)', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it('is offered until it is taken, then not again on this device', () => {
        const tour = TestBed.inject(TourService);
        expect(tour.offered()).toBe(true);

        tour.start();

        expect(tour.offered()).toBe(false);
        expect(tour.stop()).toBe(0);
        expect(localStorage.getItem(TOUR_KEY)).toBe('seen');
    });

    it('is not offered once turned down', () => {
        TestBed.inject(TourService).stopOffering();
        TestBed.resetTestingModule();

        expect(TestBed.inject(TourService).offered()).toBe(false);
    });

    it('is held back on the Today the setup ends on, and offered the next time', () => {
        TestBed.inject(TourService).holdOffer();
        expect(TestBed.inject(TourService).offered()).toBe(false);
        expect(localStorage.getItem(TOUR_KEY)).toBeNull();

        TestBed.resetTestingModule();
        expect(TestBed.inject(TourService).offered()).toBe(true);
    });

    it('steps forwards and back between its stops, and ends', () => {
        const tour = TestBed.inject(TourService);
        tour.start();
        tour.back();
        expect(tour.stop()).toBe(0);

        tour.next();
        tour.next();
        expect(tour.stop()).toBe(2);
        tour.back();
        expect(tour.stop()).toBe(1);

        tour.end();
        expect(tour.stop()).toBeNull();
        tour.next();
        expect(tour.stop()).toBeNull();
    });

    it("starts Create's tour once, leaving the tour of the app offered", () => {
        const tour = TestBed.inject(TourService);
        tour.startOnce('create');

        expect(tour.tour()).toBe('create');
        expect(tour.stop()).toBe(0);
        expect(localStorage.getItem(CREATE_TOUR_KEY)).toBe('seen');
        expect(tour.offered()).toBe(true);

        tour.end();
        tour.startOnce('create');
        expect(tour.stop()).toBeNull();
    });

    it('starts no tour over one already on', () => {
        const tour = TestBed.inject(TourService);
        tour.start();
        tour.next();
        tour.startOnce('create');

        expect(tour.tour()).toBe('app');
        expect(tour.stop()).toBe(1);
        expect(localStorage.getItem(CREATE_TOUR_KEY)).toBeNull();
    });

    it("isn't offered or started once another device's profile says it's been seen", () => {
        const tour = TestBed.inject(TourService);
        expect(tour.offered()).toBe(true);

        TestBed.inject(SettingsStore).mergeProfile({
            name: 'Sam',
            bodyFigure: 'male',
            trainingGoal: 'muscle',
            weeklySets: 10,
            weightUnit: 'kg',
            myEquipment: [],
            toursSeen: [TOUR_KEY, CREATE_TOUR_KEY],
            updatedAt: 5,
        });

        expect(tour.offered()).toBe(false);
        tour.startOnce('create');
        expect(tour.stop()).toBeNull();
        // One it hasn't seen still shows
        tour.startOnce('plan');
        expect(tour.isOn('plan')).toBe(true);
    });

    it("stops offering the tour, and still starts one, when storage's full", () => {
        const tour = TestBed.inject(TourService);
        TestBed.inject(SettingsStore).keepProfile();
        const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Full', 'QuotaExceededError');
        });
        try {
            tour.stopOffering();
            expect(tour.offered()).toBe(false);
            tour.startOnce('create');
            expect(tour.isOn('create')).toBe(true);
        } finally {
            full.mockRestore();
        }
    });
});
