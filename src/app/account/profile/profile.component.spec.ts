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
            ).toBe('For the muscle maps');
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
            ).toBe('Changes the sets a week below to suit it');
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
});
