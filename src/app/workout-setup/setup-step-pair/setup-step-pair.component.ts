import { Component, inject, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { ExercisePickerComponent } from '../exercise-picker/exercise-picker.component';
import { SetupExercises } from '../setup-exercises';
import { StepModel } from '../step-model';
import { WorkoutSetupForm } from '../workout-setup-form';
import { IconComponent } from '../../shared/components/icon/icon.component';

/**
 * A rep step's second exercise, done with it as a pair (BLD-19): its name box, with Browse,
 * under the step's own. Each rep is both, with one Done, so the reps and weight are theirs.
 */
@Component({
    selector: 'app-setup-step-pair',
    imports: [ExercisePickerComponent, FormField, IconComponent],
    template: `
        @let step = field();
        @let key = step().value().key;
        @let number = setup.text.stepNumber(index());
        <div class="picker-field">
            <label class="picker-field__label" [for]="'step-' + key + '-then-name'">
                Then, each rep
            </label>
            <div class="pair__row">
                <app-exercise-picker
                    class="pair__picker"
                    [inputId]="'step-' + key + '-then-name'"
                    [formField]="step.thenName"
                    [(exerciseId)]="step.thenExerciseId().value"
                    [inWorkout]="exercises.inWorkoutBesides(key)"
                    placeholder="e.g. Push-ups"
                    [describedBy]="'step-' + key + '-title step-' + key + '-then-hint'"
                />
                <button
                    type="button"
                    class="btn-icon"
                    [id]="'step-' + key + '-then-browse'"
                    [attr.aria-label]="'Browse exercises to pair with step ' + number"
                    (click)="exercises.startBrowse(key, number, true)"
                >
                    <app-icon>manage_search</app-icon>
                </button>
            </div>
        </div>
        <p class="pair__hint" [id]="'step-' + key + '-then-hint'">
            Each rep is both, one after the other, with one Done.
        </p>
    `,
    styles: `
        // In the step's own layout, as if its parts were directly on it
        :host {
            display: contents;
        }

        .pair__row {
            display: flex;
            align-items: center;
            gap: 0.5rem;
        }

        .pair__picker {
            flex: 1;
            min-width: 0;
        }

        .pair__hint {
            margin: -0.35rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }
    `,
})
export class SetupStepPairComponent {
    readonly field = input.required<FieldTree<StepModel, number>>();
    /** Which row it is. */
    readonly index = input.required<number>();

    protected readonly setup = inject(WorkoutSetupForm);
    protected readonly exercises = inject(SetupExercises);
}
