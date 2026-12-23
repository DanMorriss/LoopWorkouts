import { Component, computed, input, model } from '@angular/core';
import { StretchSlideDirective } from '../../shared/stretch-slide.directive';

/**
 * A few choices side by side, one of them picked, with a name over them and an optional hint
 * under: Sex, Training for and Weight units.
 */
@Component({
    selector: 'app-choice-field',
    imports: [StretchSlideDirective],
    template: `
        <fieldset class="segmented" [attr.aria-describedby]="hint() ? name() + '-hint' : null">
            <legend class="choice-field__name">{{ legend() }}</legend>
            <div class="segmented__options" [style.--count]="options().length">
                <!-- The highlight behind the chosen option, which slides between them -->
                <span
                    class="segmented__thumb"
                    [appStretchSlide]="chosenIndex()"
                    aria-hidden="true"
                ></span>
                @for (option of options(); track option.value; let i = $index) {
                    <label
                        class="segmented__option"
                        [class.segmented__option--chosen]="i === chosenIndex()"
                    >
                        <input
                            type="radio"
                            class="segmented__input"
                            [name]="name()"
                            [value]="option.value"
                            [checked]="value() === option.value"
                            (change)="value.set(option.value)"
                        />
                        <span class="segmented__label">{{ option.label }}</span>
                    </label>
                }
            </div>
            @if (hint(); as text) {
                <p class="choice-field__hint" [id]="name() + '-hint'">{{ text }}</p>
            }
        </fieldset>
    `,
    styles: `
        :host {
            display: block;
        }

        // The picker's look is shared (styles/_segmented.scss)
        .segmented {
            padding-top: 0.25rem;
        }

        .choice-field__name {
            color: var(--text);
        }

        .choice-field__hint {
            margin: 0.5rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }
    `,
})
export class ChoiceFieldComponent<T extends string> {
    readonly legend = input.required<string>();
    /** The radios' name, unique on the page, e.g. "weightUnit". */
    readonly name = input.required<string>();
    readonly options = input.required<readonly { value: T; label: string }[]>();
    readonly value = model.required<T>();
    readonly hint = input('');

    protected readonly chosenIndex = computed(() =>
        this.options().findIndex((option) => option.value === this.value())
    );
}
