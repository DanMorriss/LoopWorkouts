import { userEvent } from 'vitest/browser';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_STORAGE_KEY } from '../../shared/state/auth-storage-key';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { ActiveRunService } from '../../shared/run/active-run.service';
import { PlanStore } from '../../shared/state/plan-store.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { EQUIPMENT_CHOICES } from '../../models/exercise';
import { TourService } from '../../tour/tour.service';
import { UndoService } from '../../shared/undo/undo.service';
import {
    FakeSyncStarter,
    fakeSyncStarter,
    provideFakeSyncStarter,
} from '../../shared/testing/fake-sync';
import { PROFILE_WAIT_MS, SetupComponent } from './setup.component';

describe('SetupComponent (NAV-4)', () => {
    let starter: FakeSyncStarter;
    let navigate: ReturnType<typeof vi.spyOn>;
    let element: HTMLElement;
    let fixture: ReturnType<typeof TestBed.createComponent<SetupComponent>>;

    /** `before` runs as the app's set up, before the setup opens. */
    async function create({ signedIn = false, before = () => {} } = {}) {
        if (signedIn) {
            localStorage.setItem(AUTH_STORAGE_KEY, '{}');
        }
        starter = fakeSyncStarter();
        TestBed.configureTestingModule({
            providers: [provideRouter([]), provideFakeSyncStarter(starter)],
        });
        navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
        // As the route waits for them, to offer and start
        await TestBed.inject(WorkoutStore).loadReadyMade();
        before();
        fixture = TestBed.createComponent(SetupComponent);
        element = fixture.nativeElement as HTMLElement;
        await fixture.whenStable();
    }

    const settings = () => TestBed.inject(SettingsStore);
    const heading = () => element.querySelector('h2')?.textContent!.trim();
    // By its words, less a picked chip's ✓ and Gym equipment's arrow (icon fonts' ligatures)
    const button = (name: string) =>
        [...element.querySelectorAll('button')].find(
            (b) =>
                b
                    .textContent!.replace(/\s+/g, ' ')
                    .replace(/^check |expand_more/g, '')
                    .trim() === name
        )!;
    const choose = async (label: string) => {
        const option = [...element.querySelectorAll('label')].find((l) =>
            l.textContent!.includes(label)
        )!;
        option.querySelector('input')!.click();
        await fixture.whenStable();
    };
    const press = async (name: string) => {
        button(name).click();
        await fixture.whenStable();
    };

    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('setup', 'due');
    });
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
    });

    it('keeps its buttons in the same place on every question', async () => {
        await create();
        const places = () =>
            ['Next', 'Skip for now'].map((name) => {
                const { top, left } = button(name).getBoundingClientRect();
                return { name, top, left };
            });
        const first = places();

        for (let question = 2; question <= 4; question++) {
            await press('Next');
            expect(places()).toEqual(first);
        }
        await press('Back');
        expect(places()).toEqual(first);
        expect(first[0].top + button('Next').offsetHeight).toBeLessThanOrEqual(window.innerHeight);
    });

    it('goes on from the name by Enter', async () => {
        await create();
        element.querySelector('input')!.focus();

        await userEvent.keyboard('{Enter}');
        await fixture.whenStable();

        expect(heading()).toBe('What do you train for?');
    });

    /** Through the questions with Next as they are, from `from` to the plans. */
    const nextTo = async (to: string) => {
        for (let i = 0; i < 12 && heading() !== to; i++) {
            await press('Next');
        }
        expect(heading()).toBe(to);
    };

    it('asks one question at a time, saving each answer, then plans the week', async () => {
        // A Monday
        vi.useFakeTimers({ now: new Date(2026, 10, 30, 9).getTime(), toFake: ['Date'] });
        await create();
        expect(element.textContent).toContain('Question 1 of 11');
        expect(heading()).toBe('What should we call you?');
        expect(document.activeElement).toBe(element.querySelector('h2'));

        const name = element.querySelector('input')!;
        name.value = '  Sam ';
        name.dispatchEvent(new Event('input'));
        await press('Next');
        expect(settings().name()).toBe('Sam');

        expect(heading()).toBe('What do you train for?');
        await choose('Fitness');
        expect(settings().trainingGoal()).toBe('fitness');
        await press('Next');

        // The goal starts the sets a week at its own, without asking
        expect(settings().weeklySets()).toBe(6);
        expect(element.textContent).not.toContain('sets a week for each muscle');

        // Each question starts on an answer: At home, here
        expect(heading()).toBe('Where do you train?');
        expect(element.querySelector<HTMLInputElement>('input:checked')!.value).toBe('home');
        await choose('At a gym');
        await choose('At home');
        expect(settings().trainAt()).toBe('home');
        await press('Next');

        expect(heading()).toBe('What equipment do you have?');
        await press('Kettlebell');
        expect(button('Kettlebell').getAttribute('aria-pressed')).toBe('true');
        // With a kettlebell, its weight is asked too
        expect(element.textContent).toContain('Question 4 of 12');
        await press('Next');
        expect(settings().myEquipment()).toEqual(['kettlebell']);
        expect(settings().onlyMyEquipment()).toBe(true);

        expect(heading()).toBe('Which body should the muscle maps show?');
        await choose('Female');
        expect(settings().bodyFigure()).toBe('female');
        expect(element.querySelector('app-body-map svg')).not.toBeNull();
        expect(element.textContent).not.toContain('No muscles listed.');
        await press('Next');

        expect(heading()).toBe('Do you lift in kilograms or pounds?');
        await choose('Pounds');
        expect(settings().weightUnit()).toBe('lb');
        await press('Next');

        expect(heading()).toBe('What does your kettlebell weigh?');
        const kettlebell = element.querySelector<HTMLInputElement>('#kettlebell-weight')!;
        kettlebell.value = '35';
        kettlebell.dispatchEvent(new Event('change'));
        expect(settings().kettlebellWeight()).toBeCloseTo(16, 0);
        await press('Next');

        // Optional, in the unit just picked, and kept on this device
        expect(heading()).toBe('What do you weigh?');
        expect(element.textContent).toContain(
            "For calories burnt. Kept on this device only. Leave it empty if you'd rather not say."
        );
        const weight = element.querySelector<HTMLInputElement>('#body-weight')!;
        expect(element.textContent).toContain('lb');
        weight.value = '160';
        weight.dispatchEvent(new Event('change'));
        expect(settings().bodyWeight()).toBeCloseTo(72.6, 1);
        await press('Next');

        expect(heading()).toBe('How many days a week would you like to train?');
        await choose('4 days');
        expect(settings().daysAWeek()).toBe(4);
        await press('Next');

        // Four days, with rest between, to start with
        expect(heading()).toBe('Which days suit you?');
        expect(settings().canTrainOn()).toEqual([0, 1, 3, 4]);
        expect(element.querySelector('[aria-label="Tuesday"]')!.getAttribute('aria-pressed')).toBe(
            'true'
        );
        await press('Next');

        expect(heading()).toBe('Add stretch days?');
        expect(element.querySelector<HTMLInputElement>('input:checked')!.value).toBe('yes');
        await choose('No, just rest');
        expect(settings().includeActiveRest()).toBe(false);
        await press('Next');

        // The plans for those answers, used in one tap; Use this plan is the only way on
        expect(heading()).toBe("Here's your week");
        expect(element.textContent).toContain('Fitness, 4 days');
        // The 4-day ones first, then the 3-day ones made 4 days, to swipe to
        expect(
            [...element.querySelectorAll('.plan-card__title')].map((t) => t.textContent!.trim())
        ).toEqual([
            'Fitness, 4 days',
            'Kettlebell AMRAPs, 4 days',
            'Kettlebell, 4 days',
            'No equipment, 4 days',
        ]);
        expect(element.textContent).toContain('swipe to compare');
        expect(
            [...element.querySelectorAll('button')].some((b) => b.textContent!.trim() === 'Next')
        ).toBe(false);
        element.querySelector<HTMLButtonElement>('[aria-label="Use Fitness, 4 days"]')!.click();
        await fixture.whenStable();

        const planned = TestBed.inject(PlanStore).plan().days;
        expect(planned.flat()).not.toContain('builtin:mobility-flow');
        expect(planned.filter((day) => day.length).length).toBe(4);
        expect(settings().hasProfile()).toBe(true);
        expect(localStorage.getItem('setup')).toBeNull();
        // and not the tour as well, this time (NAV-8)
        expect(TestBed.inject(TourService).offered()).toBe(false);

        // With training today, it's offered to start now
        expect(heading()).toBe("You're all set, Sam");
        expect(element.textContent).toContain("today's workout is Tabata");
        expect(document.activeElement).toBe(element.querySelector('h2'));
        // Started, but not run here, so no run's left saved for the tests after
        const start = vi
            .spyOn(TestBed.inject(ActiveRunService), 'start')
            .mockImplementation(() => {});
        const open = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        await press('Start now');
        expect(start.mock.calls[0][0].title).toBe('Tabata');
        expect(open).toHaveBeenCalledWith(['/workout']);
    });

    it('with no training today, goes on to Today saying what comes first', async () => {
        // A Tuesday
        vi.useFakeTimers({ now: new Date(2026, 11, 1, 9).getTime(), toFake: ['Date'] });
        localStorage.setItem('setup', 'days');
        await create();
        await nextTo("Here's your week");
        // As they start: muscle, no equipment, 3 days, Monday, Wednesday and Friday
        element
            .querySelector<HTMLButtonElement>('[aria-label="Use No equipment, 3 days"]')!
            .click();
        await fixture.whenStable();

        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
        expect(TestBed.inject(UndoService).offer()?.message).toBe(
            "You're all set. First up: Cardio intervals, on Wednesday."
        );
    });

    it('later, goes on to Today, all set', async () => {
        vi.useFakeTimers({ now: new Date(2026, 10, 30, 9).getTime(), toFake: ['Date'] });
        localStorage.setItem('setup', 'week');
        await create();
        element
            .querySelector<HTMLButtonElement>('[aria-label="Use No equipment, 3 days"]')!
            .click();
        await fixture.whenStable();
        await press('Later');

        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
        expect(TestBed.inject(UndoService).offer()?.message).toBe(
            "You're all set. Change any of it on You, under Profile."
        );
    });

    it('at a gym, picks all its equipment to untick from', async () => {
        localStorage.setItem('setup', 'where');
        await create();
        await choose('At a gym');
        expect(settings().myEquipment()).toEqual(EQUIPMENT_CHOICES);
        await press('Next');
        expect(element.textContent).toContain("Most gyms have all of it, so it's all picked");

        await press('Back');
        await choose('At home');
        expect(settings().myEquipment()).toEqual([]);
    });

    it('suggests days for the days a week, keeping those picked', async () => {
        localStorage.setItem('setup', 'days');
        await create();
        await press('Next');
        expect(settings().daysAWeek()).toBe(3);
        expect(settings().canTrainOn()).toEqual([0, 2, 4]);

        // Another number: its own suggestion
        await press('Back');
        await choose('4 days');
        await press('Next');
        expect(settings().canTrainOn()).toEqual([0, 1, 3, 4]);

        // Days picked are kept
        element.querySelector<HTMLButtonElement>('[aria-label="Saturday"]')!.click();
        await press('Back');
        await press('Next');
        expect(settings().canTrainOn()).toEqual([0, 1, 3, 4, 5]);
    });

    it('asks for as many days as it trains, or none', async () => {
        localStorage.setItem('setup', 'which-days');
        await create();
        element.querySelector<HTMLButtonElement>('[aria-label="Monday"]')!.click();
        await press('Next');

        expect(heading()).toBe('Which days suit you?');
        expect(element.querySelector('[role="alert"]')!.textContent).toContain(
            'Pick at least 3 days, or none.'
        );
        element.querySelector<HTMLButtonElement>('[aria-label="Monday"]')!.click();
        await fixture.whenStable();
        expect(element.querySelector('[role="alert"]')).toBeNull();
        await press('Next');
        expect(heading()).toBe('Add stretch days?');
    });

    it("doesn't plan a week over one there is already, and is done after the body weight", async () => {
        await create({ before: () => TestBed.inject(PlanStore).add(0, 'builtin:tabata') });
        expect(element.textContent).toContain('Question 1 of 7');
        await nextTo('What do you weigh?');
        await press('Done');

        expect(TestBed.inject(PlanStore).plan().days[0]).toEqual(['builtin:tabata']);
        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
        expect(TestBed.inject(UndoService).offer()?.message).toBe(
            "You're all set. Change any of it on You, under Profile."
        );
    });

    it('goes back to the question before, as it was answered', async () => {
        await create();
        await press('Next');
        await choose('Fitness');
        await press('Back');

        expect(heading()).toBe('What should we call you?');
        await press('Next');
        expect(element.querySelector<HTMLInputElement>('input:checked')!.value).toBe('fitness');
    });

    it("isn't asked again once skipped, and opens Today, saying nothing", async () => {
        await create();
        await press('Skip for now');

        expect(localStorage.getItem('setup')).toBeNull();
        expect(settings().hasProfile()).toBe(true);
        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
        expect(TestBed.inject(UndoService).offer()).toBeNull();
        expect(TestBed.inject(TourService).offered()).toBe(false);
    });

    it('leaves the weights unset when their questions are left empty', async () => {
        await create();
        await nextTo('What equipment do you have?');
        await press('Kettlebell');
        await nextTo('What does your kettlebell weigh?');
        await press('Next');
        expect(settings().kettlebellWeight()).toBeNull();
        expect(heading()).toBe('What do you weigh?');
        await press('Next');

        expect(settings().bodyWeight()).toBeNull();
        expect(heading()).toBe('How many days a week would you like to train?');
    });

    it('signed in, takes the profile the account already has, asking nothing', async () => {
        await create({ signedIn: true });
        expect(element.textContent).toContain('Getting your profile…');
        expect(starter.start).toHaveBeenCalled();

        settings().mergeProfile({
            name: 'Sam',
            bodyFigure: 'female',
            trainingGoal: 'muscle',
            weeklySets: 10,
            weightUnit: 'kg',
            myEquipment: [],
            updatedAt: 5,
        });
        await fixture.whenStable();

        expect(localStorage.getItem('setup')).toBeNull();
        expect(navigate).toHaveBeenCalledWith('/home', { replaceUrl: true });
    });

    it('signed in, asks once the account has synced without a profile', async () => {
        await create({ signedIn: true });

        starter.status.set({ syncing: false, lastSyncedAt: 5, problem: null });
        await fixture.whenStable();

        expect(heading()).toBe('What should we call you?');
        expect(localStorage.getItem('setup')).toBe('name');
    });

    it("signed in, asks anyway if the account doesn't answer soon", async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        await create({ signedIn: true });

        vi.advanceTimersByTime(PROFILE_WAIT_MS);
        await fixture.whenStable();

        expect(heading()).toBe('What should we call you?');
    });

    it('signed in and part way through, carries on where it was, without waiting', async () => {
        localStorage.setItem('setup', 'equipment');
        await create({ signedIn: true });

        expect(heading()).toBe('What equipment do you have?');
    });

    it('left part way, picks up at the question it was on', async () => {
        await create();
        await press('Next');
        expect(localStorage.getItem('setup')).toBe('goal');
        await press('Next');
        expect(localStorage.getItem('setup')).toBe('where');
        await press('Next');
        expect(localStorage.getItem('setup')).toBe('equipment');

        // Closed and opened again (after a call, say)
        fixture.destroy();
        fixture = TestBed.createComponent(SetupComponent);
        element = fixture.nativeElement as HTMLElement;
        await fixture.whenStable();
        expect(element.textContent).toContain('Question 4 of 11');
        expect(heading()).toBe('What equipment do you have?');
        expect(document.activeElement).toBe(element.querySelector('h2'));
    });

    it("offers home kit first, and the gym's behind Gym equipment", async () => {
        localStorage.setItem('setup', 'equipment');
        await create();
        expect(
            element.querySelector('app-equipment-chips button:nth-child(2)')!.textContent
        ).toContain('Kettlebell');
        const gym = button('Gym equipment');
        expect(gym.getAttribute('aria-expanded')).toBe('false');
        expect(element.textContent).not.toContain('Barbell');

        await press('Gym equipment');
        expect(gym.getAttribute('aria-expanded')).toBe('true');
        await press('Barbell');
        expect(settings().myEquipment()).toEqual(['barbell']);
    });
});
