import { typeOnWheel } from '../../shared/testing/turn-wheel';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
    let fixture: ComponentFixture<ProfileComponent>;
    let settings: SettingsStore;

    function create() {
        fixture = TestBed.createComponent(ProfileComponent);
        fixture.detectChanges();
    }

    beforeEach(() => {
        localStorage.clear();
        settings = TestBed.inject(SettingsStore);
    });
    afterEach(() => {
        fixture.destroy();
        localStorage.clear();
    });

    const radios = (name: string) =>
        Array.from(
            fixture.nativeElement.querySelectorAll(
                `input[name="${name}"]`
            ) as NodeListOf<HTMLInputElement>
        );
    const labels = (name: string) =>
        radios(name).map((r) => r.closest('label')!.textContent!.trim());

    describe('name (SET-7)', () => {
        it('saves a name as it is left, trimmed, and shows it as kept', () => {
            create();
            const input = fixture.nativeElement.querySelector(
                'input[type="text"]'
            ) as HTMLInputElement;
            expect(input.closest('label')!.textContent).toContain('Name');
            expect(input.value).toBe('');

            input.value = '  Sam  ';
            input.dispatchEvent(new Event('change'));

            expect(settings.name()).toBe('Sam');
            expect(input.value).toBe('Sam');
        });
    });

    describe('sex', () => {
        it('offers Male and Female in a labelled group, with Male chosen to begin with', () => {
            create();

            expect(labels('bodyFigure')).toEqual(['Male', 'Female']);
            const group = radios('bodyFigure')[0].closest('fieldset')!;
            expect(group.querySelector('legend')!.textContent).toBe('Sex');
            expect(
                fixture.nativeElement.querySelector(`#${group.getAttribute('aria-describedby')}`)
                    .textContent
            ).toBe('The body the muscle maps show');
            expect(radios('bodyFigure').find((r) => r.checked)?.value).toBe('male');
        });

        it('saves Female when picked', () => {
            create();

            radios('bodyFigure')[1].click();
            fixture.detectChanges();

            expect(settings.bodyFigure()).toBe('female');
            expect(radios('bodyFigure').find((r) => r.checked)?.value).toBe('female');
        });
    });

    describe('training for', () => {
        const wheel = () =>
            fixture.nativeElement.querySelector(
                'app-weekly-sets-field [role="spinbutton"]'
            ) as HTMLElement;
        const setsHint = () =>
            fixture.nativeElement.querySelector('#weekly-sets-hint').textContent.trim();

        it('offers Muscle and Fitness in a labelled group, with Muscle chosen to begin with', () => {
            create();

            expect(labels('trainingGoal')).toEqual(['Muscle', 'Fitness']);
            const group = radios('trainingGoal')[0].closest('fieldset')!;
            expect(group.querySelector('legend')!.textContent).toBe('Training for');
            expect(radios('trainingGoal').find((r) => r.checked)?.value).toBe('muscle');
            expect(
                fixture.nativeElement.querySelector(`#${group.getAttribute('aria-describedby')}`)
                    .textContent
            ).toBe(
                'Choosing one changes Sets a week per muscle to suit it: 10 for Muscle, 6 for Fitness'
            );
        });

        it('aims each muscle at 10 sets a week to begin with, 4 on small ones', () => {
            create();

            expect(wheel().getAttribute('aria-valuenow')).toBe('10');
            expect(wheel().getAttribute('aria-labelledby')).toBe(
                'weekly-sets-label weekly-sets-hint'
            );
            expect(setsHint()).toBe('Small muscles, like the forearms, aim for 4');
        });

        it('saves the sets a week picked, with the small muscles following', async () => {
            create();
            // A freshly shown wheel jumps to its value a frame later, which would undo a turn
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);

            (
                fixture.nativeElement.querySelector(
                    'app-weekly-sets-field [data-value="14"]'
                ) as HTMLElement
            ).click();
            fixture.detectChanges();

            expect(settings.weeklySets()).toBe(14);
            expect(wheel().getAttribute('aria-valuenow')).toBe('14');
            expect(setsHint()).toBe('Small muscles, like the forearms, aim for 6');
        });

        it("puts the sets a week to Fitness's when it's picked", () => {
            create();
            settings.update({ weeklySets: 14 });

            radios('trainingGoal')[1].click();
            fixture.detectChanges();

            expect(settings.trainingGoal()).toBe('fitness');
            expect(settings.weeklySets()).toBe(6);
            expect(wheel().getAttribute('aria-valuenow')).toBe('6');
            expect(setsHint()).toBe('Small muscles, like the forearms, aim for 2');
        });
    });

    describe('weight units', () => {
        it('offers kg and lb in a labelled group, with kg chosen to begin with', () => {
            create();

            expect(labels('weightUnit')).toEqual(['Kilograms (kg)', 'Pounds (lb)']);
            expect(
                radios('weightUnit')[0].closest('fieldset')!.querySelector('legend')!.textContent
            ).toBe('Weight units');
            expect(radios('weightUnit').find((r) => r.checked)?.value).toBe('kg');
        });

        it('saves lb when picked', () => {
            create();

            radios('weightUnit')[1].click();
            fixture.detectChanges();

            expect(settings.weightUnit()).toBe('lb');
            expect(radios('weightUnit').find((r) => r.checked)?.value).toBe('lb');
        });
    });

    const field = (kind: string) =>
        fixture.nativeElement.querySelector(
            `app-weight-field[kind="${kind}"]`
        ) as HTMLElement | null;
    const wheelOf = (kind: string) => field(kind)!.querySelector('[role="spinbutton"]')!;
    const pressOn = (kind: string, key: string) =>
        wheelOf(kind).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    const says = (kind: string) => wheelOf(kind).getAttribute('aria-valuetext');
    const textOf = (id: string | null) =>
        (fixture.nativeElement.querySelector(`#${id}`) as HTMLElement).textContent!.replace(
            /\s+/g,
            ' '
        );
    const type = (kind: string, value: number | string) => {
        typeOnWheel(field(kind)!, value);
        fixture.detectChanges();
    };

    describe('my kettlebell (PRG-14)', () => {
        it('is only there for someone with a kettlebell, or its weight known', () => {
            create();
            expect(field('kettlebell')).toBeNull();

            settings.update({ myEquipment: ['kettlebell'] });
            fixture.detectChanges();
            const wheel = wheelOf('kettlebell');
            expect(textOf(wheel.getAttribute('aria-labelledby'))).toContain(
                'My kettlebell in kilograms'
            );
            expect(textOf(wheel.getAttribute('aria-describedby'))).toContain(
                'Kettlebell workouts start at this'
            );
        });

        it('starts by a usual weight, with none until turned, saved in kg', () => {
            settings.update({ myEquipment: ['kettlebell'] });
            create();
            expect(says('kettlebell')).toBe('none');

            pressOn('kettlebell', 'ArrowUp');
            fixture.detectChanges();
            expect(settings.kettlebellWeight()).toBe(16);
            expect(says('kettlebell')).toBe('16 kg');

            settings.update({ weightUnit: 'lb' });
            fixture.detectChanges();
            expect(says('kettlebell')).toBe('35.5 lb');
        });
    });

    describe('body weight (CAL-2)', () => {
        it('saves it in kg as it turns, shown in the unit chosen, on this device only', () => {
            create();
            const wheel = wheelOf('body');
            expect(textOf(wheel.getAttribute('aria-labelledby'))).toContain(
                'Body weight in kilograms'
            );
            expect(textOf(wheel.getAttribute('aria-describedby'))).toContain(
                'Kept on this device only'
            );
            expect(says('body')).toBe('none');

            type('body', 72.5);
            expect(settings.bodyWeight()).toBe(72.5);
            expect(says('body')).toBe('72.5 kg');
            expect(settings.hasProfile()).toBe(false);

            // Between the wheel's halves, and there all the same
            settings.update({ weightUnit: 'lb' });
            fixture.detectChanges();
            expect(says('body')).toBe('159.8 lb');
            expect(settings.bodyWeight()).toBe(72.5);
        });

        it('has none at the top once there is a weight, and in place while it is first set', () => {
            create();
            pressOn('body', 'ArrowDown');
            expect(settings.bodyWeight()).toBe(69.5);
            pressOn('body', 'ArrowUp');
            expect(settings.bodyWeight()).toBeNull();
            pressOn('body', 'ArrowUp');
            expect(settings.bodyWeight()).toBe(70);

            fixture.destroy();
            create();
            pressOn('body', 'Home');
            expect(settings.bodyWeight()).toBeNull();
        });

        it('keeps a weight typed before it was a wheel, between its halves', () => {
            settings.update({ bodyWeight: 72.3 });
            create();
            expect(says('body')).toBe('72.3 kg');

            pressOn('body', 'ArrowUp');
            expect(settings.bodyWeight()).toBe(72.5);
        });
    });
});
