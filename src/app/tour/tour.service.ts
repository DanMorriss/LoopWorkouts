import { computed, inject, Service, signal } from '@angular/core';
import {
    CREATE_TOUR_KEY,
    EXERCISE_TOUR_KEY,
    JOIN_TIP_KEY,
    PLAN_TOUR_KEY,
    TOUR_KEY,
    TourKey,
    WORKOUT_TOUR_KEY,
} from '../models/tours-seen';
import { SettingsStore } from '../shared/state/settings-store.service';
import { ToursSeen } from '../shared/state/tours-seen.service';

/**
 * The tours: of the app (NAV-8), of making a workout on Create (BLD-17), of the workout page
 * (RUN-13), on the first workout or a run going, or on a practice run from Help, and of the
 * Plan page on its first visit (PLN-8), and of an exercise's page on the first one opened;
 * and a tip of one stop, on Create's first Join with next.
 */
export type TourName =
    | 'app'
    | 'create'
    | 'join'
    | 'workout'
    | 'workout-practice'
    | 'plan'
    | 'exercise';

const KEYS: Record<TourName, TourKey> = {
    app: TOUR_KEY,
    create: CREATE_TOUR_KEY,
    join: JOIN_TIP_KEY,
    workout: WORKOUT_TOUR_KEY,
    // Taken from Help, it counts as seen for the first workout too
    'workout-practice': WORKOUT_TOUR_KEY,
    plan: PLAN_TOUR_KEY,
    exercise: EXERCISE_TOUR_KEY,
};

/**
 * The tours: whether Today still offers the tour of the app, and which tour and stop is
 * showing while one's on. The tours themselves, `TourComponent` with their stops,
 * load only once one starts (`AppComponent`), so none of them is in the first download.
 */
@Service()
export class TourService {
    private readonly settings = inject(SettingsStore);
    private readonly seen = inject(ToursSeen);
    /** Held back for now, straight after the setup, which is onboarding enough for one go. */
    private readonly held = signal(false);
    private readonly _tour = signal<TourName>('app');
    private readonly _stop = signal<number | null>(null);

    /**
     * Whether Progress shows example workouts in place of an empty history, while the tour is
     * showing it.
     */
    readonly sampleHistory = signal(false);
    /**
     * Whether Today offers the tour of the app: until it's taken or turned down, but not
     * on the Today the setup ends on, only from the next time the app's opened.
     */
    readonly offered = computed(() => !this.seen.has(TOUR_KEY) && !this.held());
    /** The tour showing, or the last to have shown. */
    readonly tour = this._tour.asReadonly();
    /** The stop showing, from 0, or null with no tour on. */
    readonly stop = this._stop.asReadonly();

    start(tour: TourName = 'app') {
        this.settings.tourSeen(KEYS[tour]);
        this._tour.set(tour);
        this._stop.set(0);
    }

    /** Whether startOnce() would start it: it hasn't been shown before, and no tour is on. */
    due(tour: TourName): boolean {
        return this._stop() === null && !this.seen.has(KEYS[tour]);
    }

    /** Starts the tour if it hasn't been shown before, and no tour is on. */
    startOnce(tour: TourName) {
        if (this.due(tour)) {
            this.start(tour);
        }
    }

    /** Whether `tour` is on now, e.g. for its page to show its examples. */
    isOn(tour: TourName): boolean {
        return this._stop() !== null && this._tour() === tour;
    }

    /** On to the next stop; the tour knows which is its last, and ends there instead. */
    next() {
        this._stop.update((stop) => (stop === null ? null : stop + 1));
    }

    back() {
        this._stop.update((stop) => (stop === null ? null : Math.max(0, stop - 1)));
    }

    end() {
        this._stop.set(null);
        this.sampleHistory.set(false);
    }

    /**
     * The setup's just ended: Today doesn't offer the tour as well this time, so the first
     * thing it asks is to start a workout. It's offered from the next time the app's opened.
     * Skipping the setup starts the tour instead.
     */
    holdOffer() {
        this.held.set(true);
    }

    /** Not now: Today stops offering the tour of the app. */
    stopOffering() {
        this.settings.tourSeen(TOUR_KEY);
    }
}
