import { Component, computed, input, model } from '@angular/core';
import { WORKOUT_KIND_CHOICES, WorkoutKind } from '../../../models/workout-kind';
import { StretchSlideDirective } from '../../stretch-slide.directive';

/**
 * All, Training or Stretches, the switch at the top of a Filters sheet (FilterSheetComponent)
 * on Workouts (LIB-10) and Exercises (EXR-6).
 */
@Component({
    selector: 'app-kind-switch',
    imports: [StretchSlideDirective],
    template: `
        <fieldset class="segmented">
            <legend class="sr-only">Show</legend>
            <div class="segmented__options" [style.--count]="kinds.length">
                <span
                    class="segmented__thumb"
                    [appStretchSlide]="chosen()"
                    aria-hidden="true"
                ></span>
                @for (choice of kinds; track choice.value; let i = $index) {
                    <label
                        class="segmented__option"
                        [class.segmented__option--chosen]="i === chosen()"
                    >
                        <input
                            type="radio"
                            class="segmented__input"
                            [name]="name()"
                            [value]="choice.value"
                            [checked]="kind() === choice.value"
                            (change)="kind.set(choice.value)"
                        />
                        <span class="segmented__label">{{ choice.label }}</span>
                    </label>
                }
            </div>
        </fieldset>
    `,
    styles: `
        :host {
            display: block;
        }
    `,
})
export class KindSwitchComponent {
    /** Groups its radios, so it must be unique on the page: "libraryKind". */
    readonly name = input.required<string>();
    readonly kind = model.required<WorkoutKind>();

    protected readonly kinds = WORKOUT_KIND_CHOICES;
    protected readonly chosen = computed(() =>
        this.kinds.findIndex(({ value }) => value === this.kind())
    );
}
