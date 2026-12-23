import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HistoryEntry, LoggedSet } from '../../models/history';
import { HistoryStore } from '../../shared/state/history-store.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { UndoService } from '../../shared/undo/undo.service';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { ExerciseStore } from '../../shared/state/exercise-store.service';
import { LogComponent } from './log.component';
import { PageSlide } from '../../shared/navigation/page-slide';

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

describe('LogComponent', () => {
    let fixture: ComponentFixture<LogComponent>;
    let history: HistoryStore;

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        localStorage.clear();
        TestBed.configureTestingModule({
            providers: [provideRouter([{ path: 'history', component: LogComponent }])],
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
        fixture = TestBed.createComponent(LogComponent);
        fixture.detectChanges();
    }

    const text = (selector: string) =>
        Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>).map(
            (el) => el.textContent!.replace(/\s+/g, ' ').trim()
        );
    /** A button by its accessible name, e.g. "Undo" or "Options for Sprints at 11:00 AM". */
    const button = (name: string) =>
        Array.from(document.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
            (b) => {
                // Icon fonts put the icon's name in the text ("delete"), so leave <app-icon> out
                const label =
                    b.getAttribute('aria-label') ??
                    Array.from(b.childNodes)
                        .filter((node) => node.nodeName !== 'APP-ICON')
                        .map((node) => node.textContent)
                        .join('');
                // Times use a narrow no-break space ("11:00\u202FAM"), so compare with spaces collapsed
                return label.replace(/\s+/g, ' ').trim() === name;
            }
        )!;

    it('groups workouts by day, newest first: Today, Yesterday, then the date', () => {
        create(
            makeEntry({ startedAt: NOW - 3 * DAY, title: 'Older' }),
            makeEntry({ startedAt: NOW - HOUR, title: 'This morning' }),
            makeEntry({ startedAt: NOW - DAY, title: 'Yesterday lunch' }),
            makeEntry({ startedAt: NOW - 2 * HOUR, title: 'Earlier today' })
        );

        expect(text('.log__day-label')).toEqual(['Today', 'Yesterday', 'Thursday 15 October']);
        expect(text('.entry__title')).toEqual([
            'This morning',
            'Earlier today',
            'Yesterday lunch',
            'Older',
        ]);
    });

    it('marks a line that set a new best, as the summary said', () => {
        const swing = (reps: number) => ({
            round: 0,
            step: 0,
            name: 'Swings',
            reps,
            weight: 16,
            exerciseId: 'builtin:kettlebell-swing',
        });
        create(
            makeEntry({ startedAt: NOW - 3 * DAY, sets: [swing(12)] }),
            makeEntry({ startedAt: NOW - 2 * DAY, sets: [swing(15)] }),
            makeEntry({ startedAt: NOW - HOUR, sets: [swing(15)] })
        );

        // The first time has nothing to beat, and the same again doesn't beat it
        expect(text('.entry__best')).toEqual(['New best']);
        const entries = fixture.nativeElement.querySelectorAll('.entry');
        expect(entries[1].querySelector('.entry__best')).not.toBeNull();
    });

    it('shows the last 4 weeks, with the rest behind Show older', async () => {
        create(
            makeEntry({ startedAt: NOW - HOUR, title: 'Recent' }),
            makeEntry({ startedAt: NOW - 40 * DAY, title: 'Old' }),
            makeEntry({ startedAt: NOW - 60 * DAY, title: 'Older' })
        );
        expect(text('.entry__title')).toEqual(['Recent']);

        button('Show 2 older workouts')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(text('.entry__title')).toEqual(['Recent', 'Old', 'Older']);
        expect(button('Show 2 older workouts')).toBeUndefined();
        expect(document.activeElement!.id).toBe(`entry-${NOW - 40 * DAY}-1`);
    });

    it('finds workouts by name or exercise, however long ago, saying how many', async () => {
        create(
            makeEntry({ startedAt: NOW - HOUR, title: 'Arms' }),
            makeEntry({
                startedAt: NOW - 40 * DAY,
                title: 'Legs',
                sets: [{ round: 0, step: 0, name: 'Back squat', reps: 5 }],
            })
        );
        const search = async (typed: string) => {
            const box = fixture.nativeElement.querySelector('#log-search') as HTMLInputElement;
            box.value = typed;
            box.dispatchEvent(new Event('input'));
            fixture.detectChanges();
            await fixture.whenStable();
        };

        await search('squat');
        expect(text('.entry__title')).toEqual(['Legs']);
        expect(text('.log__found')).toEqual(['1 workout']);
        expect(button('Show 1 older workout')).toBeUndefined();

        await search('row');
        expect(text('.entry__title')).toEqual([]);
        expect(text('.log__none')).toEqual(['No workouts match.']);
        // Still the log, with its search
        expect(text('h3')).toEqual(['Log']);

        await search('');
        expect(text('.entry__title')).toEqual(['Arms']);
        expect(text('.log__found')).toEqual([]);
    });

    it('shows when each one started, how long it ran, and the rounds', () => {
        create(
            makeEntry({
                activeSeconds: 754,
                roundsCompleted: 2,
                totalRounds: 5,
                outcome: 'stopped',
            })
        );

        expect(text('.entry__detail')).toEqual(['11:00 AM · ended in round 3 of 5 · 12:34 spent']);
        // Tagged as ended early, which the line above says in words
        expect(text('.entry__ended')).toEqual(['Ended early']);
        expect(
            fixture.nativeElement.querySelector('.entry__ended').getAttribute('aria-hidden')
        ).toBe('true');
        // The time is the card's big number, said in the line above for screen readers
        expect(text('.entry__time')).toEqual(['12:34 time']);
    });

    it('adds about how many calories it burnt, and its afterburn, with a body weight (CAL-1, CAL-7)', () => {
        TestBed.inject(SettingsStore).update({ bodyWeight: 80 });
        // 754 seconds with no sets, at 2.5 METs: 2.5 × 80 × 754 ÷ 3600 = 41.9, about 40; 16.8
        // of it resting, and 15% of the other 25.1 after: 3.8, about 5
        create(makeEntry({ activeSeconds: 754, roundsCompleted: 3, totalRounds: 3 }));

        expect(text('.entry__burnt [aria-hidden="true"]')).toEqual([
            'about 40 kcal',
            '+ 5 afterburn',
        ]);
        expect(text('.entry__detail .sr-only')).toEqual([
            '· 12:34 spent',
            '· about 40 calories',
            ', plus about 5 calories as your body recovers',
        ]);
    });

    it('leaves out an afterburn under 5', () => {
        TestBed.inject(SettingsStore).update({ bodyWeight: 80 });
        // 5 minutes at 2.5 METs: 16.7 kcal, about 15, and an afterburn of 1.5
        create(makeEntry({ activeSeconds: 300, roundsCompleted: 3, totalRounds: 3 }));

        expect(text('.entry__burnt [aria-hidden="true"]')).toEqual(['about 15 kcal']);
    });

    it('names the main muscles its sets worked, as a workout card does', () => {
        create(
            makeEntry({
                sets: [
                    {
                        round: 0,
                        step: 0,
                        name: 'Squats',
                        reps: 10,
                        exerciseId: 'builtin:back-squat',
                    },
                    { round: 0, step: 1, name: 'Reps', reps: 10 },
                ],
            }),
            makeEntry({ startedAt: NOW - 2 * HOUR })
        );

        expect(text('.entry__works .showcase-muscle')).toEqual(['Glutes', 'Quads']);
        // The workout with no sets of an exercise names none
        expect(fixture.nativeElement.querySelectorAll('.entry__works')).toHaveLength(1);
    });

    it('lists the sets of its rep steps under it, read out in words, in the unit chosen', () => {
        TestBed.inject(SettingsStore).update({ weightUnit: 'lb' });
        create(
            makeEntry({
                sets: [
                    { round: 0, step: 0, name: 'Bench', reps: 5, weight: 61.235 },
                    { round: 1, step: 0, name: 'Bench', reps: 5, weight: 61.235 },
                ],
            }),
            makeEntry({ startedAt: NOW - 2 * HOUR })
        );

        expect(text('.entry__sets li [aria-hidden="true"]')).toEqual(['Bench: 2 × 5 @ 135 lb']);
        expect(text('.entry__sets li .sr-only')).toEqual(['Bench, 2 sets of 5 reps at 135 lb']);
        // The workout without rep steps has no list
        expect(fixture.nativeElement.querySelectorAll('.entry__sets')).toHaveLength(1);
    });

    it("groups the sets under the workout's headings as they were when it ran (BLD-13)", () => {
        create(
            makeEntry({
                sets: [
                    { round: 0, step: 0, name: 'Bike', seconds: 300 },
                    { round: 0, step: 1, name: 'Leg press', reps: 10 },
                    { round: 0, step: 2, name: 'Step-down', reps: 10 },
                ],
                headings: [
                    { text: 'Warmup', step: 0 },
                    { text: 'Knee rehabilitation', step: 1 },
                    // Nothing was done under it, so it isn't shown
                    { text: 'Upper body', step: 3 },
                ],
            })
        );

        const items = Array.from(
            fixture.nativeElement.querySelectorAll(
                '.set-lines__heading, .entry__sets li [aria-hidden]'
            ),
            (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim()
        );
        expect(items).toEqual([
            'Warmup',
            'Bike: 5:00',
            'Knee rehabilitation',
            'Leg press: 10 reps',
            'Step-down: 10 reps',
        ]);
        // Headings within the entry, for screen readers
        expect(fixture.nativeElement.querySelectorAll('h4.set-lines__heading')).toHaveLength(2);
    });

    it('puts the lines of a superset together under its name, as it was when it ran (BLD-12)', () => {
        create(
            makeEntry({
                sets: [
                    { round: 0, step: 0, name: 'Squats', reps: 10 },
                    { round: 0, step: 1, name: 'Bench', reps: 8 },
                    { round: 0, step: 2, name: 'Row', reps: 8 },
                    { round: 1, step: 1, name: 'Bench', reps: 8 },
                    { round: 1, step: 2, name: 'Row', reps: 8 },
                ],
                supersets: [{ kind: 'superset', step: 1, steps: 3 }],
            })
        );

        // Squats on its own, then the superset's name with its lines in a list under it
        const items = Array.from(
            fixture.nativeElement.querySelectorAll('.set-lines__list > li'),
            (el: Element) =>
                el.querySelector('.set-lines__superset-name')?.textContent ??
                el.querySelector('[aria-hidden]')!.textContent
        );
        expect(items).toEqual(['Squats: 10 reps', 'Superset']);
        expect(
            Array.from(
                fixture.nativeElement.querySelectorAll('.set-lines__superset-lines li'),
                (el: Element) => el.querySelector('[aria-hidden]')!.textContent
            )
        ).toEqual(['Bench: 2 × 8', 'Row: 2 × 8']);
    });

    it('names sets of your own exercise as it is now called, and built-in ones as they ran', () => {
        const exercises = TestBed.inject(ExerciseStore);
        const mine = exercises.addOwn('Sled push', 'reps');
        exercises.updateOwn(mine.id, { ...mine, name: 'Sled drag' });
        create(
            makeEntry({
                sets: [
                    { round: 0, step: 0, name: 'Sled push', reps: 5, exerciseId: mine.id },
                    {
                        round: 0,
                        step: 1,
                        name: 'Squats',
                        reps: 8,
                        exerciseId: 'builtin:back-squat',
                    },
                ],
            })
        );

        expect(text('.entry__exercise')).toEqual(['Sled drag', 'Squats']);
        expect(text('.entry__sets li [aria-hidden="true"]')).toEqual([': 5 reps', ': 8 reps']);
    });

    it("links each exercise's sets to its page, which comes back to the run", () => {
        create(
            makeEntry({
                sets: [
                    {
                        round: 0,
                        step: 0,
                        name: 'Squats',
                        reps: 8,
                        exerciseId: 'builtin:back-squat',
                    },
                    { round: 0, step: 1, name: '', reps: 5 },
                ],
            })
        );

        const links = fixture.nativeElement.querySelectorAll('.entry__exercise');
        expect(links).toHaveLength(1);
        expect(links[0].getAttribute('href')).toMatch(/^\/exercises\/back-squat\?run=\d+-/);
        expect(text('.entry__sets li .sr-only')).toEqual([', 8 reps', 'Reps, 5 reps']);
    });

    it("opens its workout's details from the card, to favourite or copy it, coming back here", () => {
        const sprints = TestBed.inject(WorkoutStore).addWorkout({
            title: 'Sprints',
            repeats: 1,
            blocks: [],
        });
        const slide = TestBed.inject(PageSlide);
        const navigate = vi.spyOn(slide, 'navigate').mockImplementation(() => undefined);
        const entry = makeEntry({ workoutId: sprints.id });
        create(entry, makeEntry({ startedAt: NOW - 2 * HOUR, workoutId: 'deleted-since' }));

        // One link, covering its card; a workout deleted since has none
        const links = fixture.nativeElement.querySelectorAll('.entry__open[href]');
        expect(links).toHaveLength(1);
        const url = `/library/${sprints.id}?run=${encodeURIComponent(entry.id)}`;
        expect(links[0].getAttribute('href')).toBe(url);
        expect(links[0].getAttribute('aria-label')).toBe('Details of Sprints');

        links[0].click();
        expect(navigate).toHaveBeenCalledWith(url, 'in');
    });

    it('names an untitled workout', () => {
        create(makeEntry({ title: '  ' }));

        expect(text('.entry__title')).toEqual(['Untitled workout']);
    });

    /** Opens an entry's ⋮ menu and picks an item, e.g. "Delete". */
    function choose(entry: string, item: string) {
        button(`Options for ${entry}`).click();
        fixture.detectChanges();
        button(item).click();
        fixture.detectChanges();
    }

    it('deletes a workout from its menu straight away, then offers to undo', () => {
        create(
            makeEntry({ title: 'Sprints' }),
            makeEntry({ startedAt: NOW - 2 * HOUR, title: 'Plank' })
        );

        choose('Sprints at 11:00 AM', 'Delete');

        expect(text('.entry__title')).toEqual(['Plank']);
        expect(history.entries()).toHaveLength(1);
        expect(TestBed.inject(UndoService).offer()?.message).toBe('Deleted Sprints');
    });

    it('puts a deleted workout back on Undo, note and all, and focus back on its menu', () => {
        create(makeEntry({ title: 'Sprints', note: 'Felt strong' }));
        choose('Sprints at 11:00 AM', 'Delete');

        TestBed.inject(UndoService).undo();
        fixture.detectChanges();
        TestBed.tick();

        expect(text('.entry__title')).toEqual(['Sprints']);
        expect(text('.entry__note')).toEqual(['Note: Felt strong']);
        expect(document.activeElement).toBe(button('Options for Sprints at 11:00 AM'));
    });

    describe('the options menu', () => {
        const menuButton = () => button('Options for Sprints at 11:00 AM');
        const items = () => text('.menu__item');

        it('opens from the ⋮ button, which says whether it is open', () => {
            create(makeEntry());
            expect(menuButton().getAttribute('aria-expanded')).toBe('false');
            expect(items()).toEqual([]);

            menuButton().click();
            fixture.detectChanges();

            expect(menuButton().getAttribute('aria-expanded')).toBe('true');
            expect(items()).toEqual(['edit_note Add note', 'delete Delete']);
        });

        it('offers to edit or remove a note once there is one', () => {
            create(makeEntry({ note: 'Felt strong' }));

            menuButton().click();
            fixture.detectChanges();

            expect(items()).toEqual([
                'edit_note Edit note',
                'backspace Remove note',
                'delete Delete',
            ]);
        });

        it('keeps one menu open at a time, and closes on a click elsewhere', () => {
            create(makeEntry(), makeEntry({ startedAt: NOW - 2 * HOUR, title: 'Plank' }));
            menuButton().click();
            fixture.detectChanges();

            button('Options for Plank at 10:00 AM').click();
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelectorAll('.menu')).toHaveLength(1);
            expect(menuButton().getAttribute('aria-expanded')).toBe('false');

            document.body.click();
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelectorAll('.menu')).toHaveLength(0);
        });

        it('closes on Escape, with focus back on its button', async () => {
            create(makeEntry());
            menuButton().click();
            fixture.detectChanges();

            button('Delete').dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
            );
            fixture.detectChanges();
            await fixture.whenStable();

            expect(items()).toEqual([]);
            expect(document.activeElement).toBe(menuButton());
        });
    });

    describe('notes', () => {
        const noteBox = () =>
            fixture.nativeElement.querySelector('.entry input') as HTMLInputElement;

        function type(value: string) {
            noteBox().value = value;
            noteBox().dispatchEvent(new Event('input'));
            fixture.detectChanges();
        }

        async function save() {
            button('Save').click();
            fixture.detectChanges();
            await fixture.whenStable();
        }

        it('adds a note from the menu: the box opens with focus, and saves under the entry', async () => {
            create(makeEntry());
            choose('Sprints at 11:00 AM', 'Add note');
            await fixture.whenStable();

            expect(document.activeElement).toBe(noteBox());
            expect(noteBox().getAttribute('aria-describedby')).toMatch(/^entry-title-/);
            type('  Felt strong  ');
            await save();

            expect(history.entries()[0].note).toBe('Felt strong');
            expect(text('.entry__note')).toEqual(['Note: Felt strong']);
            expect(noteBox()).toBeNull();
            expect(document.activeElement).toBe(button('Options for Sprints at 11:00 AM'));
        });

        it('edits a note, starting from what it says', async () => {
            create(makeEntry({ note: 'Felt strong' }));
            choose('Sprints at 11:00 AM', 'Edit note');

            expect(noteBox().value).toBe('Felt strong');
            // How much room is left, said with the box
            expect(text('.entry__note-left')).toEqual(['109 characters left']);
            expect(noteBox().getAttribute('aria-describedby')).toContain('note-left-');
            type('Knee sore');
            fixture.detectChanges();
            expect(text('.entry__note-left')).toEqual(['111 characters left']);
            await save();

            expect(history.entries()[0].note).toBe('Knee sore');
        });

        it('keeps the note as it was on Cancel or Escape', async () => {
            create(makeEntry({ note: 'Felt strong' }));
            choose('Sprints at 11:00 AM', 'Edit note');
            type('Changed my mind');

            button('Cancel').click();
            fixture.detectChanges();
            expect(history.entries()[0].note).toBe('Felt strong');
            expect(noteBox()).toBeNull();

            choose('Sprints at 11:00 AM', 'Edit note');
            expect(noteBox().value).toBe('Felt strong');
            noteBox().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            fixture.detectChanges();
            expect(noteBox()).toBeNull();
        });

        it('removes a note from the menu, as does saving an empty one', async () => {
            create(makeEntry({ note: 'Felt strong' }));
            choose('Sprints at 11:00 AM', 'Remove note');

            expect(history.entries()[0].note).toBeUndefined();
            expect(text('.entry__note')).toEqual([]);

            choose('Sprints at 11:00 AM', 'Add note');
            type('Short-lived');
            await save();
            choose('Sprints at 11:00 AM', 'Edit note');
            type('   ');
            await save();
            expect(history.entries()[0].note).toBeUndefined();
        });

        it('keeps notes short', async () => {
            create(makeEntry());
            choose('Sprints at 11:00 AM', 'Add note');

            expect(noteBox().getAttribute('maxlength')).toBe('120');
        });
    });

    describe('changing its sets (HIS-6)', () => {
        const squats = (reps: number, set: number, weight = 60): LoggedSet => ({
            round: 0,
            step: 0,
            set,
            name: 'Squats',
            reps,
            weight,
        });
        const plank: LoggedSet = { round: 0, step: 1, name: 'Plank', seconds: 45 };
        const lifted = () =>
            makeEntry({ sets: [squats(10, 0), squats(10, 1), squats(8, 2), plank] });
        const dialog = () => document.querySelector('app-step-amounts-dialog');
        const lineButtons = () =>
            Array.from(
                fixture.nativeElement.querySelectorAll('.change-line') as NodeListOf<HTMLElement>,
                (b) => b.getAttribute('aria-label')
            );

        function openSquats() {
            choose('Sprints at 11:00 AM', 'Change reps or weight');
            button('Change Squats, sets of 10, 10, 8 reps at 60 kg').click();
            fixture.detectChanges();
        }
        /** Picks a value on one of the dialog's wheels, in order: set 1's reps, weight, ... */
        async function pick(wheel: number, value: string) {
            // A freshly shown wheel jumps to its value a frame later
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
            const picker = dialog()!.querySelectorAll('app-wheel-picker')[wheel];
            picker.querySelector<HTMLElement>(`[data-value="${value}"]`)!.click();
            fixture.detectChanges();
        }
        async function save() {
            button('Save').click();
            fixture.detectChanges();
            await fixture.whenStable();
        }

        it('is offered for a workout with rep sets, not one of only timed sets', () => {
            create(
                lifted(),
                makeEntry({ startedAt: NOW - 2 * HOUR, title: 'Plank', sets: [plank] })
            );

            button('Options for Plank at 10:00 AM').click();
            fixture.detectChanges();
            expect(text('.menu__item')).toEqual(['edit_note Add note', 'delete Delete']);

            button('Options for Sprints at 11:00 AM').click();
            fixture.detectChanges();
            expect(text('.menu__item')).toEqual([
                'edit_note Add note',
                'tune Change reps or weight',
                'delete Delete',
            ]);
        });

        it('turns its rep lines into buttons, focusing the first, and Done puts them back', async () => {
            create(lifted());
            choose('Sprints at 11:00 AM', 'Change reps or weight');
            await fixture.whenStable();

            // The plank ran as set, so stays as text
            expect(lineButtons()).toEqual(['Change Squats, sets of 10, 10, 8 reps at 60 kg']);
            expect(document.activeElement).toBe(
                button('Change Squats, sets of 10, 10, 8 reps at 60 kg')
            );

            button('Done changing').click();
            fixture.detectChanges();
            await fixture.whenStable();
            expect(lineButtons()).toEqual([]);
            expect(document.activeElement).toBe(button('Options for Sprints at 11:00 AM'));
        });

        it('corrects a set, saved to the history, then offers to undo', async () => {
            create(lifted());
            openSquats();
            expect(dialog()!.querySelector('h2')!.textContent).toBe('Squats');

            await pick(4, '10');
            await pick(5, '62.5');
            await save();

            expect(history.entries()[0].sets).toEqual([
                squats(10, 0),
                squats(10, 1),
                squats(10, 2, 62.5),
                plank,
            ]);
            expect(text('.change-line')[0]).toContain('Squats: 10 @ 60, 10 @ 60, 10 @ 62.5 kg');
            expect(document.activeElement).toBe(
                button('Change Squats, 10 reps at 60 kg, 10 reps at 60 kg, 10 reps at 62.5 kg')
            );

            const undo = TestBed.inject(UndoService);
            expect(undo.offer()?.message).toBe('Changed Squats');
            undo.undo();
            fixture.detectChanges();
            expect(history.entries()[0].sets).toEqual(lifted().sets);
        });

        it('changes nothing, and offers nothing, when closed or saved as it was', async () => {
            create(lifted());
            const before = history.entries()[0];
            openSquats();
            await pick(0, '12');
            dialog()!.querySelector<HTMLElement>('app-dialog-back button')!.click();
            fixture.detectChanges();
            // Changed, it asks first
            [...dialog()!.querySelectorAll<HTMLButtonElement>('app-unsaved-changes-dialog button')]
                .find((button) => button.textContent!.includes('Discard changes'))!
                .click();
            fixture.detectChanges();
            await fixture.whenStable();
            expect(dialog()).toBeNull();

            openSquats();
            await save();

            expect(history.entries()[0]).toEqual(before);
            expect(TestBed.inject(UndoService).offer()).toBeNull();
        });
    });

    describe('arriving from the workout summary', () => {
        const run = makeEntry({ title: 'Sprints' });

        async function arrive(url: string) {
            [run, makeEntry({ startedAt: NOW - 2 * HOUR, title: 'Plank' })].forEach((entry) =>
                history.record(entry)
            );
            const harness = await RouterTestingHarness.create();
            await harness.navigateByUrl(url, LogComponent);
            await new Promise((resolve) => setTimeout(resolve));
            harness.detectChanges();
            return harness.routeNativeElement!;
        }

        it('highlights the run, and focuses it', async () => {
            const page = await arrive(`/history?run=${run.id}`);

            const highlighted = page.querySelectorAll('.entry--highlighted');
            expect(highlighted).toHaveLength(1);
            expect(highlighted[0].textContent).toContain('Sprints');
            expect(document.activeElement).toBe(highlighted[0]);
            expect(page.querySelector('.entry input')).toBeNull();
        });

        it("opens the run's note box, ready to type", async () => {
            const page = await arrive(`/history?note=${run.id}`);

            expect(page.querySelector('.entry--highlighted input')).not.toBeNull();
            expect(document.activeElement).toBe(page.querySelector('.entry--highlighted input'));
        });

        it('ignores a run that is not in the history', async () => {
            const page = await arrive('/history?note=nope');

            expect(page.querySelectorAll('.entry--highlighted')).toHaveLength(0);
            expect(page.querySelector('.entry input')).toBeNull();
        });
    });
});
