import { Component, inject } from '@angular/core';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { WorkoutTimeComponent } from '../../shared/components/workout-time/workout-time.component';
import { SetupSave } from '../setup-save';
import { WorkoutSetupForm } from '../workout-setup-form';

/**
 * Create's foot, in its form: what's stopping the workout being saved, how long it takes
 * (LIB-9), and Save and Start, the main one (BLD-15), with why they're greyed out on a new
 * workout before anything's in it.
 */
@Component({
    selector: 'app-setup-foot',
    imports: [IconComponent, WorkoutTimeComponent],
    template: `
        @if (setup.errors.noTime(); as error) {
            <div>{{ error.message }}</div>
        }
        @if (setup.errors.noSetAmount(); as error) {
            <div>{{ error.message }}</div>
        }
        @if (setup.workoutForm().valid()) {
            <div class="mx-4 mt-4 flex justify-center">
                <app-workout-time [workout]="setup.estimated()" />
            </div>
        }
        <div class="my-4 flex flex-wrap items-center justify-center gap-3" data-tour="save">
            <button
                class="btn-pill"
                type="button"
                [disabled]="setup.workoutForm().invalid()"
                [attr.aria-describedby]="setup.errors.startHint() ? 'setup-start-hint' : null"
                (click)="save.saveOnly()"
            >
                <app-icon>bookmark_add</app-icon>
                Save
            </button>
            <button
                class="btn-main"
                type="submit"
                [disabled]="setup.workoutForm().invalid()"
                [attr.aria-describedby]="setup.errors.startHint() ? 'setup-start-hint' : null"
            >
                <app-icon>play_arrow</app-icon>
                {{ setup.editingWorkoutId() ? 'Save & start' : 'Start workout' }}
            </button>
        </div>
        @if (setup.errors.startHint(); as hint) {
            <p id="setup-start-hint" class="foot__hint">{{ hint }}</p>
        }
    `,
    styles: `
        :host {
            display: contents;
        }

        // As Create's other hints, centred under the buttons
        .foot__hint {
            margin: 0 0 0.75rem;
            color: var(--text-muted);
            font-size: 0.85rem;
            text-align: center;
        }
    `,
})
export class SetupFootComponent {
    protected readonly setup = inject(WorkoutSetupForm);
    protected readonly save = inject(SetupSave);
}
