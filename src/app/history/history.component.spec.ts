import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HistoryEntry, LoggedSet } from '../models/history';
import { HistoryStore } from '../shared/state/history-store.service';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { HistoryComponent } from './history.component';
import { TourService } from '../tour/tour.service';
import { asOneGroup } from '../models/workout';

// Midday on Sunday 18 October 2026, so "today" and "yesterday" can't flip mid-test
const NOW = new Date(2026, 9, 18, 12, 0).getTime();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function makeEntry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
    const startedAt = overrides.startedAt ?? NOW - HOUR;
    return {
        id: `${startedAt}-1`,
        workoutId: 'workout-1',
        title: 'Sprints',
        startedAt,
        endedAt: startedAt + 600_000,
        updatedAt: startedAt + 600_000,
        activeSeconds: 600,
        roundsCompleted: 3,
        totalRounds: 3,
        outcome: 'finished',
        ...overrides,
    };
}

describe('HistoryComponent', () => {
    let fixture: ComponentFixture<HistoryComponent>;
    let history: HistoryStore;

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        localStorage.clear();
        TestBed.configureTestingModule({
            providers: [provideRouter([{ path: 'history', component: HistoryComponent }])],
        });
        history = TestBed.inject(HistoryStore);
    });
    afterEach(() => {
        fixture?.destroy();
        vi.useRealTimers();
        localStorage.clear();
    });

    function create(...entries: HistoryEntry[]) {
        entries.forEach((entry) => history.record(entry));
        fixture = TestBed.createComponent(HistoryComponent);
        fixture.detectChanges();
    }

    const text = (selector: string) =>
        Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>).map(
            (el) => el.textContent!.replace(/\s+/g, ' ').trim()
        );
    const tab = (name: string) =>
        Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find(
            (el) => el.textContent!.trim() === name
        )!;
    /** The tab chosen, and the heading of the only part that's in reach. */
    const chosen = () => [
        document.querySelector('[role="tab"][aria-selected="true"]')!.textContent!.trim(),
        Array.from(document.querySelectorAll('[role="tabpanel"]:not([inert]) h3'), (el) =>
            el.textContent!.trim()
        ).join(),
    ];

    it('is titled Progress, and says there is nothing yet, linking to Workouts', () => {
        create();

        expect(fixture.nativeElement.querySelector('h2').textContent.trim()).toBe('Progress');
        expect(fixture.nativeElement.textContent).toContain(
            "Nothing here yet. After your first workout, this is where you'll see what you did, and after the next, the bests you beat."
        );
        const link = fixture.nativeElement.querySelector('a');
        expect(link.textContent.trim()).toBe('Go to workouts');
        expect(link.getAttribute('href')).toBe('/library');
    });

    it('shows example workouts while the tour shows it with nothing done, never saved (NAV-8)', () => {
        TestBed.inject(TourService).sampleHistory.set(true);
        create();

        expect(text('.history__sample')).toEqual([
            "Examples, to show what's here. Yours will replace them.",
        ]);
        expect(text('.entry__title')[0]).toBe('Swings and presses');
        expect(fixture.nativeElement.querySelector('[data-tour="progress-sample"]')).not.toBeNull();
        expect(history.entries()).toEqual([]);

        // Once the tour moves on, the page is empty again
        TestBed.inject(TourService).sampleHistory.set(false);
        fixture.detectChanges();
        expect(text('.history__sample')).toEqual([]);
        expect(fixture.nativeElement.querySelector('.history__empty')).not.toBeNull();
    });

    it('never shows the examples beside workouts of your own', () => {
        TestBed.inject(TourService).sampleHistory.set(true);
        create(makeEntry({ title: 'Mine' }));

        expect(text('.history__sample')).toEqual([]);
        expect(text('.entry__title')).toEqual(['Mine']);
    });

    it('sums up the last seven days', () => {
        create(
            makeEntry({ startedAt: NOW - HOUR, activeSeconds: 1800 }),
            makeEntry({ startedAt: NOW - 6 * DAY, activeSeconds: 2000 }),
            makeEntry({ startedAt: NOW - 8 * DAY, activeSeconds: 9999 })
        );

        expect(text('.history__summary')).toEqual(['Last 7 days: 2 workouts · 1:03:20']);
    });

    it('shows which muscles were worked in the last seven days', async () => {
        create(
            makeEntry({
                startedAt: NOW - HOUR,
                sets: [
                    {
                        round: 0,
                        step: 0,
                        name: 'Back squat',
                        reps: 5,
                        exerciseId: 'builtin:back-squat',
                    },
                    {
                        round: 0,
                        step: 1,
                        name: 'Back squat',
                        reps: 5,
                        exerciseId: 'builtin:back-squat',
                    },
                    {
                        round: 0,
                        step: 2,
                        name: 'Bench press',
                        reps: 8,
                        exerciseId: 'builtin:barbell-bench-press',
                    },
                ],
            }),
            makeEntry({
                startedAt: NOW - 9 * DAY,
                sets: [{ round: 0, step: 0, name: 'Plank', reps: 30, exerciseId: 'builtin:plank' }],
            })
        );

        expect(text('.muscles-week__title')).toEqual(['Muscles worked this week']);
        // The map's drawings come once the page has settled
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('app-body-map')).not.toBeNull();
        });
        // Shaded against their aims: two sets of 10 is short of it, so none has reached it
        expect(
            fixture.nativeElement.querySelector(
                '.body-map__shape--main:not(.body-map__shape--idle)'
            )
        ).toBeNull();
        // What the bars are is behind the ⓘ
        expect(text('.muscles-week__bars-title')).toEqual(['Sets per muscle']);
        expect(text('#muscle-bars-info-tip')[0]).toContain(
            'The line is the sets a week to aim for'
        );
        // A bar per muscle group, most worked first; the plank is too long ago to count
        const labels = text('.bars__label');
        const rows = text('.bars__row .sr-only');
        expect(labels).toHaveLength(16);
        expect(labels.slice(0, 3).map((label, i) => `${label}: ${rows[i]}`)).toEqual([
            'Glutes: 2 sets, under 10',
            'Quads: 2 sets, under 10',
            // A small muscle aims lower
            'Adductors: 1 set, under 4',
        ]);
        expect(labels.at(-1)).toBe('Upper back');
    });

    it('picks a muscle in the map and the bars at once, with its exercises', async () => {
        create(
            makeEntry({
                startedAt: NOW - HOUR,
                sets: [
                    {
                        round: 0,
                        step: 0,
                        name: 'Back squat',
                        reps: 5,
                        exerciseId: 'builtin:back-squat',
                    },
                ],
            })
        );
        const card = (): HTMLElement => fixture.nativeElement.querySelector('.muscles-week');
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(card().querySelectorAll('app-body-map')).toHaveLength(1);
        });
        const bar = (name: string) =>
            Array.from(card().querySelectorAll<HTMLButtonElement>('.bars__pick')).find(
                (pick) => pick.querySelector('.bars__label')!.textContent!.trim() === name
            )!;
        const ringed = () =>
            card().querySelectorAll('.body-map__shape--selected:not(.body-map__shape--idle)')
                .length;
        // Nothing to swipe to within the tab: the map, then the bars
        expect(card().querySelector('app-carousel')).toBeNull();
        expect(card().querySelector('.muscles-week__hint')!.textContent!.trim()).toBe(
            'Tap a muscle to find exercises for it'
        );

        // Picked from a bar: pressed there, and ringed on the map
        bar('Quads').click();
        fixture.detectChanges();
        expect(bar('Quads').getAttribute('aria-pressed')).toBe('true');
        expect(ringed()).toBeGreaterThan(0);
        const cta = card().querySelector('.muscles-week__exercises')!;
        expect(cta.textContent!.trim()).toContain('Exercises for Quads');
        expect(cta.getAttribute('href')).toBe('/exercises?muscles=quads&from=history');

        // Another moves it; tapped again, it's unpicked
        bar('Glutes').click();
        fixture.detectChanges();
        expect(bar('Quads').getAttribute('aria-pressed')).toBe('false');
        expect(bar('Glutes').getAttribute('aria-pressed')).toBe('true');
        bar('Glutes').click();
        fixture.detectChanges();
        expect(bar('Glutes').getAttribute('aria-pressed')).toBe('false');
        expect(ringed()).toBe(0);
        expect(card().querySelector('.muscles-week__exercises')).toBeNull();
    });

    it('opens on the bests, with a tab each for the rest, and leaves the suggestion to Today, and leaves the suggestion to Today', () => {
        TestBed.inject(WorkoutStore).addWorkout({
            title: 'Push',
            repeats: 3,
            blocks: asOneGroup([
                { kind: 'reps', reps: 5, name: 'Bench press', exerciseId: 'builtin:bench-press' },
            ]),
        });
        const squat: LoggedSet = {
            round: 0,
            step: 0,
            name: 'Back squat',
            reps: 5,
            exerciseId: 'builtin:back-squat',
        };
        create(makeEntry({ sets: [squat, { ...squat, round: 1 }] }));

        const element = fixture.nativeElement as HTMLElement;
        expect(element.querySelector('.suggestion')).toBeNull();
        expect(text('[role="tab"]')).toEqual(['Bests', 'Time', 'Muscles', 'Exercises', 'Log']);
        expect(chosen()).toEqual(['Bests', 'New bests this week']);
        // Each part is one page, with nothing in it to swipe
        expect(element.querySelector('app-carousel')).toBeNull();
    });

    it('opens on the tab in its address, and keeps the one chosen there', async () => {
        history.record(makeEntry());
        const harness = await RouterTestingHarness.create();
        const router = TestBed.inject(Router);

        await harness.navigateByUrl('/history?tab=time');
        expect(chosen()).toEqual(['Time', 'Time per week']);

        tab('Log').click();
        await vi.waitFor(() => expect(router.url).toBe('/history?tab=log'));
        expect(chosen()).toEqual(['Log', 'Log']);

        tab('Bests').click();
        await vi.waitFor(() => expect(router.url).toBe('/history'));

        // A run to show is in the log, and an exercise come back from in the exercises
        await harness.navigateByUrl('/history?run=1');
        expect(chosen()[0]).toBe('Log');
        await harness.navigateByUrl('/history?exercise=back-squat');
        expect(chosen()[0]).toBe('Exercises');
        // The tab bar's Progress opens it afresh
        await harness.navigateByUrl('/history');
        expect(chosen()[0]).toBe('Bests');
    });

    it('says so on a tab with nothing in the last 7 days', () => {
        create(makeEntry({ startedAt: NOW - 9 * DAY }));

        expect(text('.muscles-week__none')[0]).toContain('None in the last 7 days yet.');
        expect(text('.exercises-week__none')[0]).toContain('None in the last 7 days yet.');
    });
});
