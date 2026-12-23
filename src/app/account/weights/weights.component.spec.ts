import { typeOnWheel } from '../../shared/testing/turn-wheel';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { WeightsComponent } from './weights.component';

describe('WeightsComponent', () => {
    let fixture: ComponentFixture<WeightsComponent>;
    let settings: SettingsStore;

    function create() {
        fixture = TestBed.createComponent(WeightsComponent);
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
