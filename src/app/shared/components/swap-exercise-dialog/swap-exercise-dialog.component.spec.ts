import { TestBed } from '@angular/core/testing';
import { BUILT_IN_EXERCISES } from '../../../models/built-in-exercises';
import { Exercise } from '../../../models/exercise';
import { SettingsStore } from '../../state/settings-store.service';
import { SwapExerciseDialogComponent } from './swap-exercise-dialog.component';

describe('SwapExerciseDialogComponent', () => {
    const chainsawRow = BUILT_IN_EXERCISES.find(
        (exercise) => exercise.id === 'builtin:chainsaw-row'
    )!;

    function open(inWorkout: string[] = [], original: Exercise | null = null) {
        const fixture = TestBed.createComponent(SwapExerciseDialogComponent);
        fixture.componentRef.setInput('exercise', chainsawRow);
        fixture.componentRef.setInput('measuredBy', 'reps');
        fixture.componentRef.setInput('inWorkout', inWorkout);
        fixture.componentRef.setInput('original', original);
        fixture.detectChanges();
        const text = (selector: string) =>
            (fixture.nativeElement as HTMLElement).querySelector(selector)?.textContent?.trim();
        const names = () =>
            Array.from(
                (fixture.nativeElement as HTMLElement).querySelectorAll('.swap__option .swap__name')
            ).map((name) => name.textContent!.trim());
        /** The options' lines under their names, e.g. "Already in this workout". */
        const details = (name: string) =>
            Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.swap__option'))
                .find((option) => option.querySelector('.swap__name')!.textContent!.trim() === name)
                ?.querySelectorAll('.swap__detail') ?? [];
        return { fixture, text, names, details };
    }

    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it('offers the closest with my equipment, once picked', () => {
        TestBed.inject(SettingsStore).update({ myEquipment: ['pull-up bar'] });
        const { text, names } = open();

        expect(text('.swap__heading')).toBe('Same muscles, with your equipment');
        expect(names()).toEqual(['Pull-up', 'Chin-up']);

        // With a kettlebell, the kettlebell rows
        TestBed.inject(SettingsStore).update({ myEquipment: ['kettlebell'] });
        expect(open().names()).toEqual(
            expect.arrayContaining([
                'Kettlebell bent-over row',
                'Half-kneeling kettlebell row',
                'Kettlebell ballistic row',
            ])
        );
    });

    it('offers the closest needing other equipment, when none can be done with mine', () => {
        // No other exercise for the upper back can be done with only an ab wheel
        TestBed.inject(SettingsStore).update({ myEquipment: ['ab wheel'] });
        const { text, names } = open();

        expect(text('.swap__heading')).toBe('Same muscles, needing other equipment');
        expect(names()).toHaveLength(5);
        expect(names()).toContain('Barbell row');
        expect(text('.swap__none')).toBeUndefined();
    });

    it('says which are in the workout already, as doing one twice is often meant', () => {
        TestBed.inject(SettingsStore).update({ myEquipment: ['pull-up bar'] });
        const { details } = open(['builtin:chin-up']);

        expect(details('Chin-up')[0].textContent!.replace(/\s+/g, ' ').trim()).toBe(
            ', Already in this workout'
        );
        expect(details('Pull-up')[0].textContent).not.toContain('Already');
    });

    it('narrows them to a piece of equipment, marking the best match', () => {
        const { fixture, text, names, details } = open();
        const chips = () =>
            Array.from(
                (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
                    '.swap__kit button'
                )
            );
        const press = (label: string) => {
            chips()
                .find((chip) => chip.textContent!.trim() === label)!
                .click();
            fixture.detectChanges();
        };

        expect(chips()[0].textContent!.trim()).toBe('Any');
        expect(chips()[0].getAttribute('aria-pressed')).toBe('true');
        // A bench and a rack go with something else, so aren't choices
        expect(chips().map((chip) => chip.textContent!.trim())).not.toContain('Bench');

        press('Barbell');
        expect(chips()[0].getAttribute('aria-pressed')).toBe('false');
        expect(names()).toContain('Barbell row');
        expect(names()).not.toContain('Kettlebell bent-over row');
        expect(text('.swap__option')).toContain('Best match');
        expect(details('Barbell row')[0].textContent).toMatch(/ · .*Barbell/);

        press('Any');
        expect(names()).toHaveLength(5);
    });

    it('offers to put back the one it was swapped from', () => {
        const was = BUILT_IN_EXERCISES.find((exercise) => exercise.id === 'builtin:barbell-row')!;
        const { fixture } = open([], was);
        const picked = vi.fn();
        fixture.componentInstance.picked.subscribe(picked);
        const back = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
            '.swap__back'
        )!;

        expect(back.textContent).toContain('Put back Barbell row');
        back.click();
        expect(picked).toHaveBeenCalledWith(was);
        expect(open().fixture.nativeElement.querySelector('.swap__back')).toBeNull();
    });
});
