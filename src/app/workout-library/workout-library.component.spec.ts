import type { Mock } from 'vitest';
import { Favourites } from '../shared/state/favourites.service';
import { HistoryStore } from '../shared/state/history-store.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Workout } from '../models/workout';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { DeletionStore } from '../shared/state/deletion-store.service';
import { UndoService } from '../shared/undo/undo.service';
import { makeWorkout as baseWorkout, SimpleWorkout } from '../shared/testing/make-workout';
import { PageSlide } from '../shared/navigation/page-slide';
import { WorkoutLibraryComponent } from './workout-library.component';
import { ActiveRunService } from '../shared/run/active-run.service';
import { isActiveRest } from '../models/active-rest';
import { BUILT_IN_WORKOUTS } from '../models/built-in-workouts';
import { copyOf } from '../models/workout';
import { SettingsStore } from '../shared/state/settings-store.service';
import { fakeReducedMotion } from '../shared/testing/fake-reduced-motion';
import { LEAVING } from '../shared/layout-change';

// A new workout to add: the shared test workout without its id
function makeWorkout(overrides: Partial<SimpleWorkout> = {}): Omit<Workout, 'id'> {
    const { id: _id, ...workout } = baseWorkout(overrides);
    return workout;
}

describe('WorkoutLibraryComponent', () => {
    let fixture: ComponentFixture<WorkoutLibraryComponent>;
    let store: WorkoutStore;
    let navigate: Mock;

    beforeEach(async () => {
        localStorage.clear();
        await TestBed.configureTestingModule({
            imports: [WorkoutLibraryComponent],
            providers: [provideRouter([])],
        }).compileComponents();

        store = TestBed.inject(WorkoutStore);
        // Listed with yours once they've loaded, so every test has them
        await store.loadReadyMade();
        navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    });

    afterEach(() => localStorage.clear());

    function create() {
        fixture = TestBed.createComponent(WorkoutLibraryComponent);
        fixture.detectChanges();
    }

    /** Your own workouts' cards, not the ready-made ones' (`builtin:` ids). */
    function own(): HTMLElement[] {
        return all('.workout-card:not([data-workout^="builtin:"])');
    }

    function all(selector: string): HTMLElement[] {
        return Array.from(fixture.nativeElement.querySelectorAll(selector));
    }

    function el<T extends HTMLElement = HTMLElement>(selector: string): T | null {
        return fixture.nativeElement.querySelector(selector);
    }

    function search(query: string) {
        const input = el<HTMLInputElement>('#library-search')!;
        input.value = query;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    /** Opens the Filters sheet, and gives its chip of that name. */
    function filterChip(name: string): HTMLElement {
        if (!el('app-library-filters-sheet')) {
            click(el('#library-filters-open'));
        }
        return all('app-library-filters-sheet button').find((chip) =>
            chip.textContent!.trim().endsWith(name)
        )!;
    }

    /** The chips under the search, one for each filter that's on. */
    function filtersOn(): string[] {
        return all('.filter-bar__chip').map((chip) =>
            chip.textContent!.replace(/\s+/g, ' ').trim()
        );
    }

    function click(element: HTMLElement | null) {
        expect(element, 'element to click').not.toBeNull();
        element!.click();
        fixture.detectChanges();
    }

    /** Re-render and let after-render hooks (like focus moves) run. */
    async function settle() {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    function text(): string {
        return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
    }

    describe('with none of your own', () => {
        beforeEach(() => create());

        it('lists the ready-made ones A to Z, without badges as all are, under a line on them', () => {
            expect(text()).toContain('Start any of these, or make your own with New.');
            const titles = all('.workout-card__title').map((t) => t.textContent!.trim());
            expect(titles).toHaveLength(BUILT_IN_WORKOUTS.length);
            for (const section of ['training', 'stretches']) {
                const inIt = all(`[data-section="${section}"] .workout-card__title`).map((t) =>
                    t.textContent!.trim()
                );
                expect(inIt).toEqual(
                    [...inIt].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
                );
            }
            expect(all('.workout-card app-ready-made-badge')).toHaveLength(0);
            expect(own()).toHaveLength(0);
        });

        it('puts the few for your equipment first, under their own heading', () => {
            TestBed.inject(SettingsStore).update({ myEquipment: ['kettlebell'] });
            fixture.detectChanges();

            const headings = () => all('.library__section').map((h) => h.textContent!.trim());
            const forYou = () =>
                all('[data-section="for-you"] .workout-card__title').map((t) =>
                    t.textContent!.trim()
                );
            expect(headings()).toEqual(['For your equipment', 'More ready-made', 'Stretches']);
            expect(forYou()).toEqual([
                'Kettlebell AMRAP',
                'Kettlebell burner',
                'Kettlebell full body',
            ]);

            // Searched, it's one list again
            search('swing');
            expect(forYou()).toEqual([]);
        });

        it('says how to have some with My own or Favourites, rather than a search to change', () => {
            click(filterChip('My own'));
            expect(el('.library__count')?.textContent).toContain('None of your own yet');
            expect(el('.library__none')?.textContent).toContain('Make one with New');
            expect(text()).not.toContain('Start any of these');

            click(filterChip('My own'));
            click(filterChip('Favourites'));
            expect(el('.library__count')?.textContent).toContain('No favourites yet');
            expect(el('.library__none')?.textContent).toContain('Tap the heart on a workout');

            // A search that finds nothing is still about the search
            search('zumba');
            expect(el('.library__count')?.textContent).toContain('No workouts with "zumba"');
            expect(el('.library__none')?.textContent).toContain("Try an exercise's name");
        });

        it('slides in setup from New', () => {
            const slide = vi
                .spyOn(TestBed.inject(PageSlide), 'navigate')
                .mockImplementation(() => {});
            click(el('.library-add-button'));

            expect(slide).toHaveBeenCalledWith('/setup', 'in');
        });
    });

    describe('with workouts', () => {
        let first: Workout;
        let second: Workout;

        beforeEach(() => {
            first = store.addWorkout(
                makeWorkout({
                    title: 'Sprints',
                    workMinutes: 1,
                    workSeconds: 5,
                    restSeconds: 20,
                    repeats: 4,
                })
            );
            second = store.addWorkout(makeWorkout({ title: '   ' }));
            create();
        });

        const card = (index: number) => own()[index];

        it('shows a card per workout with its title and padded times, and no badge', () => {
            expect(own()).toHaveLength(2);
            expect(text()).not.toContain('Start any of these');
            expect(card(0).textContent).toContain('Sprints');
            expect(card(0).textContent).toContain('01:05 - 00:20 x 4');
            expect(card(0).querySelector('app-ready-made-badge')).toBeNull();
        });

        it('lists them first, under Yours, then the ready-made ones, A to Z (LIB-11)', () => {
            const titles = all('.workout-card__title').map((t) => t.textContent!.trim());
            expect(titles).toHaveLength(2 + BUILT_IN_WORKOUTS.length);
            expect(titles.slice(0, 2)).toEqual(['Sprints', 'Untitled workout']);
            expect(all('.library__section').map((h) => h.textContent!.trim())).toEqual([
                'Yours',
                'Ready-made',
                'Stretches',
            ]);
            const readyMade = all('[data-section="training"] .workout-card__title').map((t) =>
                t.textContent!.trim()
            );
            expect(readyMade).toEqual(
                [...readyMade].sort((a, b) =>
                    a.localeCompare(b, undefined, { sensitivity: 'base' })
                )
            );
            expect(el('.cdk-drop-list')).toBeNull();
        });

        it('puts the last done of yours first, and your favourites with them', async () => {
            TestBed.inject(HistoryStore).record({
                id: 'run',
                workoutId: second.id,
                title: '',
                startedAt: 1000,
                endedAt: 2000,
                activeSeconds: 60,
                roundsCompleted: 1,
                totalRounds: 1,
                outcome: 'finished',
            });
            TestBed.inject(Favourites).set('builtin:tabata', true);
            fixture.detectChanges();

            expect(
                all('[data-section="yours"] .workout-card__title').map((t) => t.textContent!.trim())
            ).toEqual(['Untitled workout', 'Sprints', 'Tabata']);
            expect(
                all('[data-section="training"] .workout-card__title').map((t) =>
                    t.textContent!.trim()
                )
            ).not.toContain('Tabata');
        });

        it('lists the ready-made ones your equipment allows first', () => {
            TestBed.inject(SettingsStore).update({ myEquipment: ['kettlebell'] });
            fixture.detectChanges();

            const readyMade = all('[data-section="training"] .workout-card__title').map((t) =>
                t.textContent!.trim()
            );
            expect(readyMade.indexOf('Kettlebell AMRAP')).toBeLessThan(
                readyMade.indexOf('Gym legs')
            );
            expect(readyMade.indexOf('20-minute AMRAP')).toBeLessThan(
                readyMade.indexOf('Gym legs')
            );
            // Those using it before those needing nothing
            expect(readyMade.indexOf('Kettlebell AMRAP')).toBeLessThan(
                readyMade.indexOf('20-minute AMRAP')
            );
        });

        it('labels a workout with a blank title as "Untitled workout"', () => {
            expect(card(1).textContent).toContain('Untitled workout');
        });

        it('slides in setup from the New button at the top', () => {
            const slide = vi
                .spyOn(TestBed.inject(PageSlide), 'navigate')
                .mockImplementation(() => {});
            click(el('.library-add-button'));

            expect(slide).toHaveBeenCalledWith('/setup', 'in');
        });

        it('has a title, as the other pages do', () => {
            expect(el('h2.library__title')?.textContent?.trim()).toBe('Workouts');
            expect(el('.library__top .library-add-button')?.getAttribute('aria-label')).toBe(
                'New workout'
            );
        });

        describe('details', () => {
            it('come back with focus on its card', async () => {
                fixture.destroy();
                Object.defineProperty(TestBed.inject(ActivatedRoute).snapshot, 'queryParamMap', {
                    value: convertToParamMap({ details: first.id }),
                    configurable: true,
                });
                create();
                await settle();

                expect(document.activeElement).toBe(card(0).querySelector('.workout-card__open'));
            });
        });

        describe('searching and filtering', () => {
            const titles = () => all('.workout-card__title').map((t) => t.textContent?.trim());

            it('shows every workout, with no count, until something is chosen', () => {
                expect(el('#library-search')).not.toBeNull();
                expect(all('.workout-card')).toHaveLength(2 + BUILT_IN_WORKOUTS.length);
                expect(el('.library__count')).toBeNull();
            });

            it('finds workouts by name, saying how many of them show', () => {
                search('sprint');

                expect(titles()).toEqual(['Sprints']);
                expect(el('.library__count [role="status"]')?.textContent?.trim()).toBe(
                    `1 of ${2 + BUILT_IN_WORKOUTS.length} workouts`
                );
            });

            it('says when none match, and clears the search to show them all again', () => {
                search('rowing');
                expect(all('.workout-card')).toHaveLength(0);
                expect(el('.library__count [role="status"]')?.textContent?.trim()).toBe(
                    'No workouts with "rowing"'
                );
                // With somewhere to go from there
                expect(el('.library__none')?.textContent).toContain('make your own with New');

                click(el('.library__clear'));

                expect(all('.workout-card')).toHaveLength(2 + BUILT_IN_WORKOUTS.length);
                expect(el<HTMLInputElement>('#library-search')!.value).toBe('');
            });

            it('marks a favourite with its heart, and shows only favourites', () => {
                const heart = card(1).querySelector<HTMLElement>('.favourite-button')!;
                expect(heart.getAttribute('aria-label')).toBe('Favourite workout');
                click(heart);
                expect(TestBed.inject(Favourites).ids().has(store.workouts()[1].id)).toBe(true);
                expect(
                    card(1).querySelector('.favourite-button')?.getAttribute('aria-pressed')
                ).toBe('true');

                click(filterChip('Favourites'));

                expect(filterChip('Favourites').getAttribute('aria-pressed')).toBe('true');
                expect(all('.workout-card')).toHaveLength(1);
                expect(card(0).textContent).toContain('Untitled workout');
            });

            it("doesn't open its details or start it from its heart", () => {
                const slide = vi.spyOn(TestBed.inject(PageSlide), 'navigate');
                click(card(0).querySelector('.favourite-button'));

                expect(slide).not.toHaveBeenCalled();
                expect(navigate).not.toHaveBeenCalled();
            });

            it('opens every filter in a sheet, counting the workouts as they are picked', async () => {
                const total = 2 + BUILT_IN_WORKOUTS.length;
                expect(el('app-muscle-chips')).toBeNull();
                click(el('#library-filters-open'));
                await settle();

                const sheet = el('app-library-filters-sheet')!;
                expect(document.activeElement?.id).toBe('library-filters-title');
                expect(sheet.querySelector('app-equipment-filter')).not.toBeNull();
                const show = () => sheet.querySelector('.btn-main');
                expect(show()?.textContent?.trim()).toBe(`Show ${total} workouts`);

                click(filterChip('Glutes'));
                const left = all('.workout-card').length;
                expect(left).toBeLessThan(total);
                expect(show()?.textContent?.trim()).toBe(`Show ${left} workouts`);

                // With none left there's nothing to show, and it says so
                click(filterChip('Favourites'));
                expect(show()).toBeNull();
                expect(sheet.querySelector('[role="status"]')?.textContent?.trim()).toBe(
                    'No workouts match'
                );
            });

            it('filters by where, how long and push or pull, each with a chip to take it off', async () => {
                click(filterChip('Gym'));
                expect(titles()).toEqual([
                    'Gym extras',
                    'Gym full body',
                    'Gym legs',
                    'Gym pull',
                    'Gym push',
                ]);
                // One place at a time
                click(filterChip('At home'));
                expect(filterChip('Gym').getAttribute('aria-pressed')).toBe('false');
                expect(titles()).not.toContain('Gym push');
                click(filterChip('Gym'));

                click(filterChip('16–30 min'));
                click(filterChip('Push'));
                expect(titles()).toEqual(['Gym push']);
                click(filterChip('Pull'));
                // Half of Gym full body is one or the other
                expect(titles()).toEqual(['Gym full body', 'Gym pull', 'Gym push']);
                expect(filtersOn()).toEqual([
                    'Remove filter: Gym close',
                    'Remove filter: 16–30 min close',
                    'Remove filter: Push close',
                    'Remove filter: Pull close',
                ]);

                click(el('#library-filter-push'));
                expect(titles()).toEqual(['Gym pull']);

                click(el('.filter-sheet__clear'));
                await settle();
                expect(filtersOn()).toEqual([]);
                expect(all('.workout-card')).toHaveLength(2 + BUILT_IN_WORKOUTS.length);
            });

            it('keeps what was picked as Show closes the sheet, with focus back on Filters', async () => {
                click(filterChip('Glutes'));
                click(el('app-library-filters-sheet .btn-main'));
                await settle();

                await vi.waitFor(() => expect(el('app-library-filters-sheet')).toBeNull());
                expect(document.activeElement?.id).toBe('library-filters-open');
                expect(el('#library-filters-open')?.textContent).toContain('1 on');
                expect(filtersOn()).toEqual(['Remove filter: Glutes close']);
            });

            it('takes a filter off with its chip, focus going to the next, then to Filters', async () => {
                TestBed.inject(SettingsStore).update({
                    workoutKind: 'training',
                    onlyMyEquipment: true,
                });
                await settle();
                expect(filtersOn()).toEqual([
                    'Remove filter: Training close',
                    'Remove filter: What I have close',
                ]);

                click(el('#library-filter-kind'));
                await settle();
                expect(TestBed.inject(SettingsStore).workoutKind()).toBe('all');
                expect(document.activeElement?.id).toBe('library-filter-kit');

                click(el('#library-filter-kit'));
                await settle();
                expect(filtersOn()).toEqual([]);
                expect(document.activeElement?.id).toBe('library-filters-open');
                expect(all('.workout-card')).toHaveLength(2 + BUILT_IN_WORKOUTS.length);
            });

            it("clears the filters from the sheet, leaving the search, and all from the page's", async () => {
                search('sprint');
                click(filterChip('My own'));
                click(el('.filter-sheet__clear'));
                await settle();
                expect(filtersOn()).toEqual([]);
                expect(titles()).toEqual(['Sprints']);
                expect(document.activeElement?.id).toBe('library-filters-title');

                click(el('.library__clear'));
                await settle();
                expect(all('.workout-card')).toHaveLength(2 + BUILT_IN_WORKOUTS.length);
            });

            it('shows a workout just saved, whatever the list was cut down to', async () => {
                search('sprint');
                fixture.destroy();
                Object.defineProperty(TestBed.inject(ActivatedRoute).snapshot, 'queryParamMap', {
                    value: convertToParamMap({ saved: second.id }),
                    configurable: true,
                });
                create();
                await settle();

                expect(own()).toHaveLength(2);
                expect(card(1).classList).toContain('workout-card--highlighted');
            });

            it('keeps the search coming back to the page, e.g. from details', () => {
                search('sprint');
                fixture.destroy();
                create();

                expect(titles()).toEqual(['Sprints']);
                expect(el<HTMLInputElement>('#library-search')!.value).toBe('sprint');
            });
        });

        describe('arriving from Save in Create (BLD-15)', () => {
            async function arriveFrom(saved: string, param = 'saved') {
                fixture.destroy();
                // The snapshot keeps the map it made for the first render, so replace it
                Object.defineProperty(TestBed.inject(ActivatedRoute).snapshot, 'queryParamMap', {
                    value: convertToParamMap({ [param]: saved }),
                });
                create();
                await settle();
            }

            it('highlights the saved workout, with focus on it, and says it was saved', async () => {
                await arriveFrom(second.id);

                expect(card(1).classList).toContain('workout-card--highlighted');
                expect(card(0).classList).not.toContain('workout-card--highlighted');
                expect(document.activeElement).toBe(card(1).querySelector('.workout-card__start'));
                expect(el('[aria-live]')?.textContent).toContain('Saved Untitled workout');
            });

            it('highlights nothing for a workout no longer in the library', async () => {
                await arriveFrom('gone');

                expect(all('.workout-card--highlighted')).toHaveLength(0);
                expect(el('[aria-live]')?.textContent?.trim()).toBe('');
            });

            it('highlights nothing arriving any other way', () => {
                expect(all('.workout-card--highlighted')).toHaveLength(0);
            });
        });

        describe('starting a workout', () => {
            const startButton = (index: number) =>
                card(index).querySelector<HTMLElement>('.workout-card__start')!;

            it('starts in one press of its play button, and goes to the workout page', () => {
                click(startButton(0));

                expect(store.activeWorkout()).toEqual(first);
                expect(navigate).toHaveBeenCalledWith(['/workout']);
            });

            it('lets keyboard users start one, each card being a button named for it', () => {
                startButton(1).focus();

                expect(document.activeElement).toBe(startButton(1));
                expect(startButton(0).getAttribute('aria-label')).toBe('Start Sprints');
                expect(startButton(1).getAttribute('aria-label')).toBe('Start workout');
            });
        });

        describe('options menu', () => {
            const menuButton = (index: number) =>
                card(index).querySelector<HTMLElement>('.workout-card__action--menu');

            it('opens and closes, and reports its state to screen readers', () => {
                expect(menuButton(0)?.getAttribute('aria-expanded')).toBe('false');

                click(menuButton(0));
                expect(card(0).querySelector('.workout-card__menu')).not.toBeNull();
                expect(menuButton(0)?.getAttribute('aria-expanded')).toBe('true');

                click(menuButton(0));
                expect(card(0).querySelector('.workout-card__menu')).toBeNull();
            });

            it('only has one menu open at a time', () => {
                click(menuButton(0));
                click(menuButton(1));

                expect(all('.workout-card__menu')).toHaveLength(1);
                expect(card(1).querySelector('.workout-card__menu')).not.toBeNull();
            });

            it('closes on a click elsewhere on the page', () => {
                click(menuButton(0));

                click(el('.library-screen'));

                expect(all('.workout-card__menu')).toHaveLength(0);
            });

            it('edits the workout by sliding in setup with its id', () => {
                const slide = vi
                    .spyOn(TestBed.inject(PageSlide), 'navigate')
                    .mockImplementation(() => {});
                click(menuButton(1));
                click(card(1).querySelector('.workout-card__menu-item--edit'));

                expect(slide).toHaveBeenCalledWith(`/setup?editId=${second.id}`, 'in');
            });

            it('closes on Escape and puts focus back on its button', async () => {
                click(menuButton(0));
                const editButton = card(0).querySelector<HTMLElement>(
                    '.workout-card__menu-item--edit'
                )!;
                editButton.focus();

                editButton.dispatchEvent(
                    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
                );
                await settle();

                expect(card(0).querySelector('.workout-card__menu')).toBeNull();
                expect(document.activeElement).toBe(menuButton(0));
            });
        });

        it('makes a copy of one from its options, keeping both, and opens it in Create', () => {
            const slide = vi
                .spyOn(TestBed.inject(PageSlide), 'navigate')
                .mockImplementation(() => {});
            click(card(0).querySelector('.workout-card__action--menu'));
            click(card(0).querySelector('.workout-card__menu-item--copy'));

            expect(store.workouts().map((w) => w.title)).toEqual([
                'Sprints',
                '   ',
                'Sprints (copy)',
            ]);
            expect(slide).toHaveBeenCalledWith(`/setup?editId=${store.workouts()[2].id}`, 'in');
            expect(TestBed.inject(UndoService).offer()?.message).toBe('Made a copy of "Sprints"');
        });

        describe('deleting', () => {
            const undo = () => TestBed.inject(UndoService);

            function deleteFromMenu(index: number) {
                click(card(index).querySelector('.workout-card__action--menu'));
                click(card(index).querySelector('.workout-card__menu-item--danger'));
            }

            it('deletes straight away, without asking, and offers Undo naming it', () => {
                deleteFromMenu(0);

                expect(el('[role="dialog"]')).toBeNull();
                expect(store.workouts()).toEqual([second]);
                expect(own()).toHaveLength(1);
                expect(JSON.parse(localStorage.getItem('workouts')!)).toEqual([second]);
                expect(undo().offer()?.message).toBe('Deleted "Sprints"');
            });

            it('describes an untitled workout without empty quotes', () => {
                deleteFromMenu(1);

                expect(undo().offer()?.message).toBe('Deleted a workout');
            });

            it('puts it back where it was on Undo, with focus on its menu', async () => {
                deleteFromMenu(0);

                undo().undo();
                await settle();

                // Dated after its deletion, which may have reached other devices already
                const restored = { ...first, updatedAt: store.workouts()[0].updatedAt };
                expect(restored.updatedAt).toBeGreaterThan(first.updatedAt);
                expect(store.workouts()).toEqual([restored, second]);
                expect(JSON.parse(localStorage.getItem('workouts')!)).toEqual([restored, second]);
                expect(
                    TestBed.inject(DeletionStore).deletedAt('workout', first.id)
                ).toBeUndefined();
                expect(document.activeElement).toBe(
                    card(0).querySelector('.workout-card__action--menu')
                );
            });

            it('says to start a ready-made one once the last of yours is deleted', () => {
                deleteFromMenu(0);
                deleteFromMenu(0);

                expect(text()).toContain('Start any of these, or make your own with New.');
                expect(undo().offer()?.message).toBe('Deleted a workout');
            });

            describe('closing the offer without undoing', () => {
                it('moves focus to New', async () => {
                    deleteFromMenu(0);

                    undo().dismiss();
                    await settle();

                    expect(document.activeElement).toBe(el('.library-add-button'));
                });
            });
        });
    });

    describe('ready-made workouts (LIB-6)', () => {
        const readyCard = (id: string) => el(`[data-workout="${id}"]`)!;
        // Not a moved card's copy, still fading out where it was
        const titles = () =>
            all(`.workout-card:not([${LEAVING}]) .workout-card__title`).map((t) =>
                t.textContent!.trim()
            );
        function choose(source: string) {
            const input = all('.segmented__option')
                .find((o) => o.textContent!.includes(source))!
                .querySelector('input')!;
            input.click();
            fixture.detectChanges();
        }

        it('starts one as it is from its play button, with no copy made', () => {
            create();
            const run = vi.spyOn(TestBed.inject(ActiveRunService), 'start');
            click(readyCard('builtin:gym-legs').querySelector('.workout-card__start'));

            expect(run).toHaveBeenCalledWith(store.findAnyWorkout('builtin:gym-legs'));
            expect(navigate).toHaveBeenCalledWith(['/workout']);
            expect(store.workouts()).toEqual([]);
        });

        it('opens its details from the card', () => {
            create();
            expect(
                readyCard('builtin:gym-legs')
                    .querySelector('.workout-card__open')!
                    .getAttribute('href')
            ).toBe('/library/builtin:gym-legs');
        });

        it('makes a copy from its options, opens it in Create, and offers Undo', () => {
            create();
            const slide = vi
                .spyOn(TestBed.inject(PageSlide), 'navigate')
                .mockImplementation(() => {});
            click(readyCard('builtin:gym-legs').querySelector('.workout-card__action--menu'));
            click(readyCard('builtin:gym-legs').querySelector('.workout-card__menu-item--copy'));

            const copy = store.workouts()[0];
            expect(copy.title).toBe('Gym legs (copy)');
            expect(slide).toHaveBeenCalledWith(`/setup?editId=${copy.id}`, 'in');
            expect(TestBed.inject(UndoService).offer()?.message).toBe('Made a copy of "Gym legs"');

            TestBed.inject(UndoService).undo();
            expect(store.workouts()).toEqual([]);
        });

        it('lists a copy added before beside the ready-made one, without the badge', () => {
            store.addWorkout(copyOf(BUILT_IN_WORKOUTS.find((w) => w.title === 'Gym legs')!));
            create();

            expect(titles().filter((title) => title === 'Gym legs')).toHaveLength(2);
            expect(own()[0].querySelector('app-ready-made-badge')).toBeNull();
        });

        it('makes one a favourite with its heart, shown with Favourites', () => {
            create();
            click(readyCard('builtin:gym-legs').querySelector('.favourite-button'));
            click(filterChip('Favourites'));

            expect(titles()).toEqual(['Gym legs']);
            expect(store.workouts()).toEqual([]);
        });

        describe('a heart that moves a card to Yours', () => {
            const cards = () => all('.workout-card').map((card) => card.dataset['workout']);

            // Without the browser's own scroll anchoring, as Safari has none
            beforeEach(() => {
                fakeReducedMotion(true);
                document.documentElement.style.overflowAnchor = 'none';
            });
            afterEach(() => {
                document.documentElement.style.overflowAnchor = '';
                window.scrollTo({ top: 0, behavior: 'instant' });
            });

            /** Hearts the card halfway down, scrolled into view, and gives the cards round it. */
            async function heartHalfwayDown() {
                create();
                const ids = cards();
                const at = Math.floor(ids.length / 2);
                const card = readyCard(ids[at]!);
                card.scrollIntoView({ block: 'center', behavior: 'instant' });
                const before = readyCard(ids[at - 1]!);
                const top = before.getBoundingClientRect().top;
                const heart = card.querySelector<HTMLElement>('.favourite-button')!;
                heart.focus();
                click(heart);
                await settle();
                return { id: ids[at]!, before, top, after: readyCard(ids[at + 1]!) };
            }

            it('keeps the card before it where it was on screen, so the place is not lost', async () => {
                const { id, before, top } = await heartHalfwayDown();

                expect(cards()[0]).toBe(id);
                expect(before.getBoundingClientRect().top).toBeCloseTo(top, 0);
            });

            it('moves focus to the card that takes its place, and says where it went', async () => {
                const { id, after } = await heartHalfwayDown();

                expect(document.activeElement).toBe(after.querySelector('.favourite-button'));
                // A copy fades out where it was, out of the way of screen readers
                expect(el(`[${LEAVING}]`)?.getAttribute('aria-hidden')).toBe('true');
                expect(el('[aria-live="polite"]')?.textContent).toBe(
                    `${store.findAnyWorkout(id)!.title} is a favourite, under Yours`
                );
            });
        });

        it('hides those needing what you have not got, with Only what I have on', () => {
            TestBed.inject(SettingsStore).update({
                myEquipment: ['kettlebell'],
                onlyMyEquipment: true,
            });
            create();

            expect(titles()).not.toContain('Gym legs');
            expect(titles()).toContain('Kettlebell full body');
            expect(el('.library__count')?.textContent).toContain(
                `of ${BUILT_IN_WORKOUTS.length} workouts`
            );
        });

        it('is searched with your own', () => {
            store.addWorkout(makeWorkout({ title: 'Legs at home' }));
            create();
            search('legs');

            expect(titles()).toContain('Legs at home');
            expect(titles()).toContain('Gym legs');
            expect(titles()).not.toContain('Tabata');
        });

        it('shows only your own with My own', () => {
            store.addWorkout(makeWorkout({ title: 'Sprints' }));
            create();
            const mine = filterChip('My own');

            click(mine);
            expect(mine.getAttribute('aria-pressed')).toBe('true');
            expect(titles()).toEqual(['Sprints']);
            expect(el('.library__count')?.textContent).toContain('1 of');

            click(el('.library__clear'));
            expect(titles()).toHaveLength(1 + BUILT_IN_WORKOUTS.length);
        });

        describe('stretches (LIB-10)', () => {
            const stretchTitles = BUILT_IN_WORKOUTS.filter(isActiveRest).map((w) => w.title);
            const section = (id: string) =>
                all(`[data-section="${id}"] .workout-card__title`).map((t) =>
                    t.textContent!.trim()
                );

            it('lists the workouts of only stretches after the rest, under Stretches', () => {
                create();

                expect(all('.library__section').at(-1)?.textContent?.trim()).toBe('Stretches');
                expect([...section('stretches')].sort()).toEqual([...stretchTitles].sort());
                expect(section('training')).not.toContain('Mobility flow');
                expect(titles().slice(-stretchTitles.length).sort()).toEqual(
                    [...stretchTitles].sort()
                );
            });

            it('shows only stretches, or none, remembering the choice', () => {
                create();
                click(el('#library-filters-open'));

                choose('Stretches');
                expect([...titles()].sort()).toEqual([...stretchTitles].sort());
                // All of them are stretches, so there's no heading to say so
                expect(el('.library__section')).toBeNull();
                expect(TestBed.inject(SettingsStore).workoutKind()).toBe('stretches');

                choose('Training');
                expect(titles()).toHaveLength(BUILT_IN_WORKOUTS.length - stretchTitles.length);
                expect(titles()).not.toContain('Mobility flow');
                expect(el('.library__count')?.textContent).toContain(
                    `of ${BUILT_IN_WORKOUTS.length} workouts`
                );

                click(el('.library__clear'));
                expect(titles()).toHaveLength(BUILT_IN_WORKOUTS.length);
                expect(TestBed.inject(SettingsStore).workoutKind()).toBe('all');
            });

            it('starts with the kind of workout picked last time', () => {
                TestBed.inject(SettingsStore).update({ workoutKind: 'training' });
                create();
                click(el('#library-filters-open'));

                expect(
                    el<HTMLInputElement>('input[name="libraryKind"][value="training"]')!.checked
                ).toBe(true);
                expect(titles()).not.toContain('Full-body stretch');
            });
        });
    });
});
