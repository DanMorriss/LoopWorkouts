import { Component, inject, input } from '@angular/core';
import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { FieldTree } from '@angular/forms/signals';
import { SetupDrag } from '../setup-drag';
import { StepKindMenuComponent } from '../step-kind-menu/step-kind-menu.component';
import { StepMenuComponent } from '../step-menu/step-menu.component';
import { StepModel } from '../step-model';
import { SetupSteps } from '../setup-steps';
import { WorkoutSetupForm } from '../workout-setup-form';
import { IconComponent } from '../../shared/components/icon/icon.component';

/** A step's row: its handle, kind, number and summary, what opens it, and its ⋮ menu. */
@Component({
    selector: 'app-setup-step-header',
    imports: [CdkDragHandle, IconComponent, StepKindMenuComponent, StepMenuComponent],
    templateUrl: './setup-step-header.component.html',
    styleUrl: './setup-step-header.component.scss',
    host: { class: 'step__header' },
})
export class SetupStepHeaderComponent {
    readonly field = input.required<FieldTree<StepModel, number>>();
    /** Which row it is. */
    readonly index = input.required<number>();

    protected readonly setup = inject(WorkoutSetupForm);
    protected readonly steps = inject(SetupSteps);
    protected readonly drag = inject(SetupDrag);
}
