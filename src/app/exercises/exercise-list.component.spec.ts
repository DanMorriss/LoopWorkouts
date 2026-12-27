import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BUILT_IN_EXERCISES } from '../models/built-in-exercises';
import { isStretch } from '../models/built-in-stretches';
import { ExerciseStore } from '../shared/state/exercise-store.service';
import { HistoryStore } from '../shared/state/history-store.service';
import { SettingsStore } from '../shared/state/settings-store.service';
import { ExerciseListComponent } from './exercise-list.component';

describe('ExerciseListComponent', () => {
    let fixture: ComponentFixture<ExerciseListComponent>;

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('data-version', '4');
        TestBed.configureTestingModule({ providers: [provideRouter([])] });
    });
    afterEach(() => {
        fixture.destroy();
        localStorage.clear();
    });

    async function create() {
        fixture = TestBed.createComponent(ExerciseListComponent);
        await render();
    }

    async function render() {
        fixture.detectChanges();
        await fixture.whenStable();
    }

    const el = (): HTMLElement => fixture.nativeElement;
    const names = (selector = '.exercise-cards__list') =>
        Array.from(el().querySelectorAll(`${selector} .exercise-card__name`)).map((name) =>
            name.firstChild!.textContent!.trim()
        );
    const button = (text: string) =>
        (Array.from(el().querySelectorAll('button')) as HTMLButtonElement[]).find(
            (b) => b.textContent!.replace(/check|expand_more|expand_less|add/g, '').trim() === text
        )!;

    async function openFilters() {
        el().querySelector<HTMLButtonElement>('#exercise-filters-open')!.click();
        await render();
    }

    // The body map is folded away under the sheet's chips until opened
    async function openMap() {
        await openFilters();
        button('Pick on the body map').click();
        await render();
    }

    async function search(text: string) {
        const box = el().querySelector('#exercise-search') as HTMLInputElement;
        box.value = text;
        box.dispatchEvent(new Event('input'));
        await render();
    }

    it('lists every exercise A to Z, with how many there are', async () => {
        await create();

        const sorted = BUILT_IN_EXERCISES.map((e) => e.name).sort((a, b) => a.localeCompare(b));
        expect(names()).toEqual(sorted);
        expect(el().querySelector('[role="status"]')!.textContent!.trim()).toBe(
            `${BUILT_IN_EXERCISES.length} exercises`
        );
    });

    it("shows each one's main muscles and equipment, and links to its page", async () => {
        await create();

        const card = Array.from(el().querySelectorAll('.exercise-card')).find((c) =>
            c.textContent!.includes('Back squat')
        ) as HTMLAnchorElement;
        expect(card.getAttribute('href')).toBe('/exercises/back-squat');
        expect(card.querySelector('.exercise-card__muscles')!.textContent).toBe('Quads, Glutes');
        expect(card.querySelector('.exercise-card__equipment')!.textContent).toBe('Barbell, rack');
    });

    it('marks your own exercises', async () => {
        TestBed.inject(ExerciseStore).addOwn('Sled push', 'reps');
        await create();

        const card = Array.from(el().querySelectorAll('.exercise-card')).find((c) =>
            c.textContent!.includes('Sled push')
        )!;
        expect(card.querySelector('.exercise-card__tag')!.textContent).toBe('Your own');
    });

    it('searches by name and other names, best match first', async () => {
        await create();

        await search('press-up');

        expect(names()[0]).toBe('Push-up');
        expect(el().querySelector('.exercise-card__also')!.textContent).toBe(
            'Also called Press-up'
        );
    });

    it('cuts the list down to any picked main muscle, toggling each chip', async () => {
        await create();
        await openFilters();

        button('Calves').click();
        button('Forearms').click();
        await render();

        expect(names().length).toBeGreaterThan(0);
        for (const name of names()) {
            const exercise = BUILT_IN_EXERCISES.find((e) => e.name === name)!;
            expect(
                exercise.mainMuscles.includes('calves') || exercise.mainMuscles.includes('forearms')
            ).toBe(true);
        }
        expect(button('Calves').getAttribute('aria-pressed')).toBe('true');
        expect(button('Forearms').getAttribute('aria-pressed')).toBe('true');
        expect(button('All muscles').getAttribute('aria-pressed')).toBe('false');

        const firstCard = el().querySelector('.exercise-card') as HTMLAnchorElement;
        expect(firstCard.getAttribute('href')).toContain('?muscles=calves,forearms');

        button('Calves').click();
        await render();

        expect(button('Calves').getAttribute('aria-pressed')).toBe('false');
        expect(button('Forearms').getAttribute('aria-pressed')).toBe('true');

        button('All muscles').click();
        await render();

        expect(button('All muscles').getAttribute('aria-pressed')).toBe('true');
        expect(button('Forearms').getAttribute('aria-pressed')).toBe('false');
    });

    it('cuts the list down to pushes or pulls, with a muscle too', async () => {
        await create();
        await openFilters();

        button('Pull').click();
        await render();
        expect(names()).toContain('Pull-up');
        expect(names()).not.toContain('Push-up');
        expect(names()).not.toContain('Back squat');

        button('Shoulders').click();
        await render();
        expect(names()).toContain('Face pull');
        expect(names()).not.toContain('Overhead press');
        expect(names()).not.toContain('Pull-up');

        const href = el().querySelector('.exercise-card')!.getAttribute('href');
        expect(href).toContain('?movement=pull&muscles=shoulders');

        button('Clear all').click();
        await render();
        expect(button('Pull').getAttribute('aria-pressed')).toBe('false');
        expect(names()).toHaveLength(BUILT_IN_EXERCISES.length);
    });

    it('cuts the list down to stretches, or all but them', async () => {
        await create();
        await openFilters();
        const stretches = BUILT_IN_EXERCISES.filter((e) => isStretch(e.id)).length;
        const pick = async (kind: string) => {
            el().querySelector<HTMLInputElement>(`input[value="${kind}"]`)!.click();
            await render();
        };

        await pick('stretches');
        expect(names()).toHaveLength(stretches);
        expect(names()).toContain('Cat-cow');
        expect(el().querySelector('.exercise-card')!.getAttribute('href')).toContain(
            '?kind=stretches'
        );

        await pick('training');
        expect(names()).toHaveLength(BUILT_IN_EXERCISES.length - stretches);
        expect(names()).not.toContain('Cat-cow');

        // Its chip goes back to all
        el().querySelector<HTMLButtonElement>('#exercise-filter-kind')!.click();
        await render();
        expect(names()).toHaveLength(BUILT_IN_EXERCISES.length);
    });

    it("cuts the list down to what's done at home, or needs a gym", async () => {
        await create();
        await openFilters();

        button('Gym').click();
        await render();
        expect(names()).toContain('Back squat');
        expect(names()).not.toContain('Push-up');
        const gym = names().length;

        // One at a time
        button('At home').click();
        await render();
        expect(button('Gym').getAttribute('aria-pressed')).toBe('false');
        expect(names()).toContain('Push-up');
        expect(names()).toContain('Goblet squat');
        expect(names()).not.toContain('Back squat');
        expect(names()).toHaveLength(BUILT_IN_EXERCISES.length - gym);

        // Someone who trains only at home has their own rack there
        TestBed.inject(SettingsStore).update({
            trainAt: 'home',
            myEquipment: ['barbell', 'rack'],
            onlyMyEquipment: false,
        });
        await render();
        expect(names()).toContain('Back squat');
    });

    it('folds the body map away until asked, with its toggle saying so', async () => {
        await create();
        await openFilters();
        expect(el().querySelector('app-body-map')).toBeNull();
        expect(button('Pick on the body map').getAttribute('aria-expanded')).toBe('false');

        button('Pick on the body map').click();
        await render();
        expect(el().querySelector('#exercise-list-map app-body-map')).not.toBeNull();
        expect(button('Hide the body map').getAttribute('aria-expanded')).toBe('true');

        button('Hide the body map').click();
        await render();
        expect(el().querySelector('app-body-map')).toBeNull();
    });

    it('picks muscles from the body map and keeps chips and URL in sync', async () => {
        await create();
        await openMap();

        const shapeFor = (muscle: string) => {
            const label = `${muscle.charAt(0).toUpperCase()}${muscle.slice(1)}`;
            return el().querySelector(`g[aria-label="${label}"]`) as SVGGElement;
        };

        shapeFor('quads').dispatchEvent(new MouseEvent('click'));
        await render();

        expect(button('Quads').getAttribute('aria-pressed')).toBe('true');
        const firstCard = el().querySelector('.exercise-card') as HTMLAnchorElement;
        expect(firstCard.getAttribute('href')).toContain('?muscles=quads');

        button('Quads').click();
        await render();

        const quadsShape = shapeFor('quads');
        expect(button('Quads').getAttribute('aria-pressed')).toBe('false');
        expect(quadsShape.getAttribute('aria-pressed')).toBe('false');
    });

    it('picks abductors from the body map', async () => {
        await create();
        await openMap();

        const abductors = el().querySelector('g[aria-label="Abductors"]') as SVGGElement;
        abductors.dispatchEvent(new MouseEvent('click'));
        await render();

        expect(button('Abductors').getAttribute('aria-pressed')).toBe('true');
        expect(abductors.getAttribute('aria-pressed')).toBe('true');
    });

    it('can de-select from the body-map selected-muscle list', async () => {
        await create();
        await openMap();

        const shapeFor = (muscle: string) => {
            const label = `${muscle.charAt(0).toUpperCase()}${muscle.slice(1)}`;
            return el().querySelector(`g[aria-label="${label}"]`) as SVGGElement;
        };

        shapeFor('quads').dispatchEvent(new MouseEvent('click'));
        await render();
        expect(button('Quads').getAttribute('aria-pressed')).toBe('true');

        const remove = el().querySelector('button[aria-label="Remove Quads"]') as HTMLButtonElement;
        remove.click();
        await render();

        expect(button('Quads').getAttribute('aria-pressed')).toBe('false');
    });

    it('shows only what you can do with your equipment once some is picked, remembered', async () => {
        await create();
        await openFilters();
        const onlyMine = () => el().querySelector<HTMLButtonElement>('[role="switch"]')!;
        expect(onlyMine().getAttribute('aria-checked')).toBe('false');
        el().querySelector<HTMLButtonElement>('.kit__edit')!.click();
        await render();
        // The first equipment picked turns the switch on, as the setup does
        button('Pull-up bar').click();
        await render();

        const settings = TestBed.inject(SettingsStore);
        expect(settings.myEquipment()).toEqual(['pull-up bar']);
        expect(settings.onlyMyEquipment()).toBe(true);
        expect(onlyMine().getAttribute('aria-checked')).toBe('true');
        expect(names()).toContain('Pull-up');
        expect(names()).toContain('Push-up');
        expect(names()).not.toContain('Back squat');

        // Turned off, it stays off as more is picked
        onlyMine().click();
        await render();
        button('Barbell').click();
        await render();
        expect(settings.onlyMyEquipment()).toBe(false);
        expect(names()).toContain('Back squat');
    });

    it('shows only what needs nothing with No equipment, which a piece takes off', async () => {
        await create();
        await openFilters();
        el().querySelector<HTMLButtonElement>('.kit__edit')!.click();
        await render();
        const kit = () => el().querySelector('.kit__edit')!.textContent!.replace(/\s+/g, ' ');
        expect(kit()).toContain('My equipment: none picked');

        button('No equipment').click();
        await render();

        const settings = TestBed.inject(SettingsStore);
        expect(settings.myEquipment()).toEqual(['none']);
        expect(settings.onlyMyEquipment()).toBe(true);
        expect(kit()).toContain('My equipment: no equipment');
        expect(button('No equipment').getAttribute('aria-pressed')).toBe('true');
        expect(names()).toContain('Push-up');
        expect(names()).not.toContain('Pull-up');

        button('Pull-up bar').click();
        await render();
        expect(settings.myEquipment()).toEqual(['pull-up bar']);
        expect(button('No equipment').getAttribute('aria-pressed')).toBe('false');

        button('No equipment').click();
        await render();
        expect(settings.myEquipment()).toEqual(['none']);
        expect(button('Pull-up bar').getAttribute('aria-pressed')).toBe('false');
    });

    it('offers to clear the filters when nothing matches', async () => {
        await create();
        await search('zzz');

        expect(el().textContent).toContain('No exercises match.');
        button('Clear all').click();
        await render();

        expect(names()).toHaveLength(BUILT_IN_EXERCISES.length);
        expect(document.activeElement?.id).toBe('exercise-filters-open');
        // With nothing on, there's nothing to clear
        expect(button('Clear all')).toBeUndefined();
    });

    it('counts what the filters leave, and shows each that is on as a chip to take off', async () => {
        await create();
        await search('squat');
        await openFilters();
        const show = () => el().querySelector('app-filter-sheet .btn-main');
        button('Glutes').click();
        button('Quads').click();
        await render();
        expect(show()?.textContent?.trim()).toBe(`Show ${names().length} exercises`);

        (show() as HTMLButtonElement).click();
        await render();
        await vi.waitFor(() => expect(el().querySelector('app-filter-sheet')).toBeNull());
        expect(document.activeElement?.id).toBe('exercise-filters-open');

        // Focus goes to the next chip, then back to Filters; the search stays
        el().querySelector<HTMLButtonElement>('#exercise-filter-glutes')!.click();
        await render();
        expect(document.activeElement?.id).toBe('exercise-filter-quads');
        el().querySelector<HTMLButtonElement>('#exercise-filter-quads')!.click();
        await render();
        expect(document.activeElement?.id).toBe('exercise-filters-open');
        expect(el().querySelector('.filter-bar__chip')).toBeNull();
        expect(el().querySelector<HTMLInputElement>('#exercise-search')!.value).toBe('squat');
    });

    it('says in the sheet when the filters leave none', async () => {
        await create();
        await search('back squat');
        await openFilters();
        button('Calves').click();
        await render();

        const sheet = el().querySelector('app-filter-sheet')!;
        expect(sheet.querySelector('.btn-main')).toBeNull();
        expect(sheet.querySelector('[role="status"]')!.textContent).toBe('No exercises match');
    });

    it('keeps hidden exercises apart, at the end', async () => {
        TestBed.inject(ExerciseStore).setHidden('builtin:plank', true);
        await create();

        expect(names()).not.toContain('Plank');
        const toggle = el().querySelector<HTMLButtonElement>('.exercises__hidden-toggle')!;
        expect(toggle.textContent).toContain('Hidden from the picker (1)');
        toggle.click();
        await render();

        expect(names('#exercise-list-hidden')).toEqual(['Plank']);
    });

    it('makes a new exercise of your own, and goes to its page', async () => {
        await create();
        const router = TestBed.inject(Router);
        const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

        el().querySelector<HTMLButtonElement>('#exercise-list-new')!.click();
        await render();
        const name = el().querySelector('#exercise-editor-name') as HTMLInputElement;
        name.value = 'Sled drag';
        name.dispatchEvent(new Event('input'));
        await render();
        el()
            .querySelector('app-exercise-editor form')!
            .dispatchEvent(new Event('submit', { cancelable: true }));
        await render();

        const made = TestBed.inject(ExerciseStore).own()[0];
        expect(made.name).toBe('Sled drag');
        expect(navigate).toHaveBeenCalledWith(`/exercises/${made.id}`);
        expect(el().querySelector('app-exercise-editor')).toBeNull();
    });

    it('shows the latest and best of each exercise done in a workout', async () => {
        const startedAt = Date.now();
        TestBed.inject(HistoryStore).record({
            id: 'run',
            workoutId: 'legs',
            title: 'Legs',
            startedAt,
            endedAt: startedAt + 1000,
            activeSeconds: 1,
            roundsCompleted: 2,
            totalRounds: 2,
            outcome: 'finished',
            sets: [
                {
                    round: 0,
                    step: 0,
                    name: 'Back squat',
                    reps: 5,
                    weight: 100,
                    exerciseId: 'builtin:back-squat',
                },
                {
                    round: 1,
                    step: 0,
                    name: 'Back squat',
                    reps: 5,
                    weight: 100,
                    exerciseId: 'builtin:back-squat',
                },
            ],
        });
        await create();
        await search('back squat');

        const card = el().querySelector('.exercise-card')!;
        const progress = card
            .querySelector('.exercise-card__progress')!
            .textContent!.replace(/\s+/g, ' ');
        expect(progress).toContain('Latest 2 × 5 @ 100 kg');
        // One weight, always the same, so its reps at it
        expect(progress).toContain('Best 100 kg × 5');
        expect(el().querySelectorAll('.exercise-card__progress').length).toBe(1);
    });
});

describe('ExerciseListComponent, by its address: its search, and from the Plan page (PLN-1)', () => {
    beforeEach(() => {
        localStorage.clear();
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    { path: 'plan', children: [] },
                    { path: 'exercises', component: ExerciseListComponent },
                ]),
            ],
        });
    });
    afterEach(() => localStorage.clear());

    async function open(url: string) {
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl(url);
        harness.fixture.detectChanges();
        await harness.fixture.whenStable();
        return harness.routeNativeElement!;
    }

    it('goes back to it with ‹ Plan, and keeps it in the links to exercises', async () => {
        const page = await open('/exercises?muscles=triceps&from=plan');

        const back = page.querySelector('.back-link')!;
        expect(back.textContent).toContain('Plan');
        expect(back.getAttribute('href')).toBe('/plan');
        const card = page.querySelector<HTMLAnchorElement>('app-exercise-card a')!;
        expect(card.getAttribute('href')).toMatch(/\?muscles=triceps&from=plan$/);
    });

    it('keeps the search in the address and the links to exercises, and opens with it', async () => {
        const page = await open('/exercises?q=squat&muscles=quads');

        const box = page.querySelector<HTMLInputElement>('#exercise-search')!;
        expect(box.value).toBe('squat');
        const card = page.querySelector<HTMLAnchorElement>('app-exercise-card a')!;
        expect(card.textContent!.toLowerCase()).toContain('squat');
        expect(card.getAttribute('href')).toMatch(/\?q=squat&muscles=quads$/);

        box.value = 'lunge';
        box.dispatchEvent(new Event('input'));
        await vi.waitFor(() => expect(TestBed.inject(Router).url).toContain('q=lunge'));
        expect(TestBed.inject(Router).url).toBe('/exercises?q=lunge&muscles=quads');

        page.querySelector<HTMLButtonElement>('button[aria-label="Clear search"]')!.click();
        await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/exercises?muscles=quads'));
    });

    it('opens with push or pull from the address, and takes it off there', async () => {
        const page = await open('/exercises?movement=push,nope,push&muscles=triceps');

        const chips = page.querySelectorAll<HTMLElement>('.filter-bar__chip');
        expect([...chips].map((chip) => chip.id)).toEqual([
            'exercise-filter-push',
            'exercise-filter-triceps',
        ]);

        chips[0].click();
        await vi.waitFor(() =>
            expect(TestBed.inject(Router).url).toBe('/exercises?muscles=triceps')
        );
    });

    it('opens with the kind and where from the address, and Clear all takes every one off', async () => {
        const page = await open('/exercises?kind=training&where=gym&movement=push&muscles=chest');

        const chips = page.querySelectorAll<HTMLElement>('.filter-bar__chip');
        expect([...chips].map((chip) => chip.id)).toEqual([
            'exercise-filter-kind',
            'exercise-filter-gym',
            'exercise-filter-push',
            'exercise-filter-chest',
        ]);

        [...page.querySelectorAll('button')]
            .find((b) => b.textContent!.trim() === 'Clear all')!
            .click();
        await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/exercises'));
    });

    it("ignores a kind or place it doesn't know", async () => {
        const page = await open('/exercises?kind=yoga&where=beach');

        expect(page.querySelector('.filter-bar__chip')).toBeNull();
    });

    it.each(['/exercises', '/exercises?from=elsewhere'])(
        "has no ‹ at %s, as a tab of its own or from a page it doesn't know",
        async (url) => {
            expect((await open(url)).querySelector('.back-link')).toBeNull();
        }
    );
});
