import { Component, input, model } from '@angular/core';

/**
 * A few choices in a Filters sheet (FilterSheetComponent), as chips under a heading: how long a
 * workout takes, push or pull. Any of them can be picked, or with `one`, one at a time;
 * pressing a picked one takes it off, and with none picked the filter's off.
 */
@Component({
    selector: 'app-filter-choices',
    template: `
        <h3 class="choices__heading">{{ heading() }}</h3>
        <div class="choices" role="group" [attr.aria-label]="heading()">
            @for (choice of choices(); track choice.value) {
                <button
                    type="button"
                    class="choices__chip"
                    [attr.aria-pressed]="selected().includes(choice.value)"
                    (click)="toggle(choice.value)"
                >
                    {{ choice.label }}
                </button>
            }
        </div>
    `,
    styles: `
        @use 'chip' as *;

        :host {
            display: block;
        }

        .choices__heading {
            @include chips-heading;
        }

        .choices {
            @include chips-row;
        }

        .choices__chip {
            @include chip;
        }
    `,
})
export class FilterChoicesComponent<T extends string> {
    readonly heading = input.required<string>();
    readonly choices = input.required<readonly { value: T; label: string }[]>();
    /** Whether picking one takes the others off. */
    readonly one = input(false);
    readonly selected = model.required<T[]>();

    protected toggle(value: T) {
        const picked = this.selected();
        if (picked.includes(value)) {
            this.selected.set(picked.filter((other) => other !== value));
        } else {
            this.selected.set(this.one() ? [value] : [...picked, value]);
        }
    }
}
