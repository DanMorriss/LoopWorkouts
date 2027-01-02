import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HistoryEntry, LoggedSet } from '../../models/history';
import { weightToKg } from '../../models/weight';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { HistoryStore } from '../../shared/state/history-store.service';
import { ExercisesThisWeekComponent } from './exercises-this-week.component';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 10, 14, 15).getTime();

const squat = (reps: number, weight?: number): LoggedSet => ({
    round: 0,
    step: 0,
    name: 'Squats',
    reps,
    ...(weight === undefined ? {} : { weight }),
    exerciseId: 'builtin:back-squat',
});
const bench = (reps: number, weight = 60): LoggedSet => ({
    round: 0,
    step: 1,
    name: 'Bench',
    reps,
    weight,
    exerciseId: 'builtin:bench-press',
});
const cobra = (seconds: number): LoggedSet => ({
    round: 0,
    step: 3,
    name: 'Cobra stretch',
    seconds,
    exerciseId: 'builtin:cobra-stretch',
});
const plank = (seconds: number): LoggedSet => ({
    round: 0,
    step: 2,
    name: 'Plank',
    seconds,
    exerciseId: 'builtin:plank',
});

function entry(daysAgo: number, sets: LoggedSet[]): HistoryEntry {
    const startedAt = NOW - daysAgo * DAY;
    return {
        id: `${startedAt}-w`,
        workoutId: 'w',
        title: 'Legs',
        startedAt,
        endedAt: startedAt + 60_000,
        updatedAt: startedAt,
        activeSeconds: 60,
        roundsCompleted: 1,
        totalRounds: 1,
        outcome: 'finished',
        sets,
    };
}

describe('ExercisesThisWeekComponent (PRG-13)', () => {
    let fixture: ComponentFixture<ExercisesThisWeekComponent>;

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        localStorage.clear();
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    { path: '', pathMatch: 'full', children: [] },
                    { path: 'history', component: ExercisesThisWeekComponent },
                ]),
            ],
        });
    });
    afterEach(() => {
        fixture?.destroy();
        vi.useRealTimers();
        localStorage.clear();
    });

    function create(...entries: HistoryEntry[]) {
        const history = TestBed.inject(HistoryStore);
        entries.forEach((item) => history.record(item));
        fixture = TestBed.createComponent(ExercisesThisWeekComponent);
        fixture.detectChanges();
    }

    const el = () => fixture.nativeElement as HTMLElement;
    const texts = (selector: string) =>
        [...el().querySelectorAll(selector)].map((node) =>
            node.textContent!.replace(/\s+/g, ' ').trim()
        );

    it("lists each exercise's reps or time and a pip a set, most sets first", () => {
        create(
            entry(1, [squat(10, 60), squat(10, 60), squat(8, 60), plank(45), plank(60)]),
            entry(2, [bench(8), bench(8)]),
            entry(10, [bench(6, 70), squat(50)])
        );

        expect(texts('.exercises-week__name')).toEqual(['Back squat', 'Bench press', 'Plank']);
        expect(texts('.exercises-week__total')).toEqual([
            '28 reps · 1,680 kg',
            '16 reps · 960 kg',
            '1:45',
        ]);
        expect(texts('.exercises-week__row .sr-only')).toEqual([
            ', 28 reps in 3 sets, 1,680 kg lifted',
            ', 16 reps in 2 sets, 960 kg lifted',
            ', 1 minute 45 seconds in 2 sets',
        ]);
        const pips = [...el().querySelectorAll('app-set-pips')].map((row) =>
            [...row.children].map((pip) =>
                pip.classList.contains('pip--timed') ? 'timed' : 'reps'
            )
        );
        expect(pips).toEqual([
            ['reps', 'reps', 'reps'],
            ['reps', 'reps'],
            ['timed', 'timed'],
        ]);
        // The whole row goes to the exercise, whose ‹ comes back here
        expect(el().querySelector('.exercises-week__row')!.getAttribute('href')).toBe(
            '/exercises/back-squat?from=progress'
        );
    });

    const cards = () =>
        [...el().querySelectorAll('.summary-cards__card')].map((card) =>
            [...card.querySelectorAll('.summary-cards__label, .sr-only')]
                .map((part) => part.textContent!.trim())
                .join(' ')
        );
    const choices = () => [...el().querySelectorAll<HTMLInputElement>('.segmented__input')];

    it('adds up what the rows list, leaving out what would be 0', () => {
        create(
            entry(1, [squat(10, 60), squat(10, 60), bench(8), cobra(30)]),
            entry(2, [bench(8)]),
            entry(3, [cobra(30)]),
            entry(10, [squat(50)])
        );
        // The third day's workout had only a stretch in it
        expect(cards()).toEqual(['Exercises 2', 'Workouts 2', 'Reps 36', 'Weight lifted 2,160 kg']);

        fixture.destroy();
        localStorage.clear();
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [provideRouter([])] });
        create(entry(1, [plank(45)]));
        expect(cards()).toEqual(['Exercise 1', 'Workout 1']);
    });

    it('lists stretches apart, under the switch', () => {
        create(entry(1, [squat(10), cobra(30)]), entry(2, [cobra(30)]));
        expect(texts('.exercises-week__name')).toEqual(['Back squat']);
        expect(texts('.segmented__label')).toEqual(['Exercises', 'Stretches']);

        // New cards, so their numbers all roll in again, even one that's the same for both
        const before = el().querySelector('app-summary-cards');
        choices()[1].click();
        fixture.detectChanges();
        expect(el().querySelectorAll('app-summary-cards')).toHaveLength(1);
        expect(el().querySelector('app-summary-cards')).not.toBe(before);
        expect(texts('.exercises-week__name')).toEqual(['Cobra stretch']);
        expect(cards()).toEqual(['Stretch 1', 'Workouts 2']);
    });

    it('grows the pips in once they come into view', async () => {
        create(entry(1, [squat(10), squat(10)]));
        const grown = () => el().querySelector('app-set-pips')!.classList.contains('grown');
        expect(grown()).toBe(false);
        el().scrollIntoView();
        await vi.waitFor(() => {
            fixture.detectChanges();
            expect(grown()).toBe(true);
        });
    });

    it('says so on the kind with none, still with the switch', () => {
        create(entry(1, [squat(10)]));
        choices()[1].click();
        fixture.detectChanges();
        expect(texts('.exercises-week__none')).toEqual([
            'None in the last 7 days yet. Do a stretch in a workout and it shows here.',
        ]);
        expect(choices()).toHaveLength(2);
    });

    it('comes back to the stretches, by the address or from one', async () => {
        TestBed.inject(HistoryStore).record(entry(1, [squat(10), cobra(30)]));
        const harness = await RouterTestingHarness.create();
        const names = () =>
            [...harness.routeNativeElement!.querySelectorAll('.exercises-week__name')].map(
                (name) => name.textContent
            );
        await harness.navigateByUrl('/history?tab=exercises');
        harness.routeNativeElement!.querySelectorAll<HTMLElement>('.segmented__input')[1].click();
        const router = TestBed.inject(Router);
        await vi.waitFor(() => expect(router.url).toBe('/history?tab=exercises&kind=stretches'));

        for (const back of ['tab=exercises&kind=stretches', 'exercise=cobra-stretch']) {
            await harness.navigateByUrl('/');
            await harness.navigateByUrl(`/history?${back}`);
            expect(names()).toEqual(['Cobra stretch']);
        }
    });

    it('shows the volume in pounds when they are chosen', () => {
        TestBed.inject(SettingsStore).update({ weightUnit: 'lb' });
        create(entry(1, [squat(10, weightToKg(135, 'lb')), squat(10, weightToKg(135, 'lb'))]));
        expect(texts('.exercises-week__total')).toEqual(['20 reps · 2,700 lb']);
    });

    it('says so with nothing done in the last 7 days', () => {
        create(entry(8, [squat(10)]));
        expect(el().querySelector('.exercises-week__row')).toBeNull();
        expect(choices()).toEqual([]);
        expect(texts('.exercises-week__none')).toEqual([
            'None in the last 7 days yet. Do a workout and each of its exercises shows here.',
        ]);
    });

    it('brings the row come back to from its page into view, focused', async () => {
        const ids = [
            'back-squat',
            'bench-press',
            'plank',
            'push-up',
            'dumbbell-lunge',
            'walking-lunge',
        ];
        const history = TestBed.inject(HistoryStore);
        history.record(
            entry(1, [
                ...ids.map((id, step) => ({
                    round: 0,
                    step,
                    name: id,
                    reps: 5,
                    exerciseId: `builtin:${id}`,
                })),
                // Fewest sets of all, so last
                { round: 0, step: 9, name: 'Deadlift', reps: 1, exerciseId: 'builtin:deadlift' },
            ])
        );
        history.record(
            entry(
                2,
                ids.map((id, step) => ({
                    round: 0,
                    step,
                    name: id,
                    reps: 5,
                    exerciseId: `builtin:${id}`,
                }))
            )
        );

        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/history?exercise=deadlift');
        harness.fixture.detectChanges();
        await harness.fixture.whenStable();

        const page = harness.fixture.nativeElement as HTMLElement;
        expect(page.querySelectorAll('.exercises-week__row')).toHaveLength(7);
        expect(document.activeElement?.id).toBe('week-deadlift');
        expect(document.activeElement?.querySelector('.exercises-week__name')?.textContent).toBe(
            'Deadlift'
        );
    });
});
