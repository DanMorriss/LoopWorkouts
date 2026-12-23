import { Component, input, model } from '@angular/core';
import { injectFocusAfterRender } from '../../focus-after-render';
import { IconComponent } from '../icon/icon.component';
import { SearchFieldComponent } from '../search-field/search-field.component';
import { FilterOn } from './filter-on';

/**
 * Over a page's list (Workouts' and Exercises'): the search, with a Filters button beside it
 * that opens the rest in a sheet (FilterSheetComponent), so the list starts high on a phone.
 * Under them, a chip for each filter that's on, pressed to take it off. The page shows its own
 * sheet, while `open`, and closes it with `close()`, which puts focus back on Filters.
 */
@Component({
    selector: 'app-filter-bar',
    imports: [IconComponent, SearchFieldComponent],
    template: `
        <div class="filter-bar__row">
            <app-search-field
                class="filter-bar__search"
                [inputId]="idPrefix() + '-search'"
                [placeholder]="placeholder()"
                [labelHidden]="true"
                [(value)]="query"
            />
            <button
                type="button"
                class="btn-pill filter-bar__open"
                [id]="idPrefix() + '-filters-open'"
                [class.filter-bar__open--on]="on().length"
                aria-haspopup="dialog"
                (click)="open.set(true)"
            >
                <app-icon>tune</app-icon>
                Filters
                @if (on().length; as count) {
                    <span class="filter-bar__count"
                        >{{ count }}<span class="sr-only"> on</span></span
                    >
                }
            </button>
        </div>
        @if (on().length) {
            <ul class="filter-bar__on" aria-label="Filters on">
                @for (filter of on(); track filter.id) {
                    <li>
                        <button
                            type="button"
                            class="filter-bar__chip"
                            [id]="chipId(filter)"
                            (click)="takeOff(filter)"
                        >
                            <span class="sr-only">Remove filter: </span>{{ filter.label }}
                            <app-icon class="filter-bar__chip-icon">close</app-icon>
                        </button>
                    </li>
                }
            </ul>
        }
    `,
    styleUrl: './filter-bar.component.scss',
})
export class FilterBarComponent {
    /** Starts the ids of its search, button and chips, which must be unique on the page. */
    readonly idPrefix = input.required<string>();
    readonly placeholder = input.required<string>();
    /** The filters that are on; the search isn't one. */
    readonly on = input.required<readonly FilterOn[]>();
    readonly query = model('');
    /** Whether the page's sheet is showing. */
    readonly open = model(false);

    private readonly focus = injectFocusAfterRender();

    /** Closes the sheet; focus goes back to Filters. */
    close() {
        this.open.set(false);
        this.focusFilters();
    }

    /** For when what had focus goes with the filters, such as Clear all. */
    focusFilters() {
        this.focus(`${this.idPrefix()}-filters-open`);
    }

    protected chipId(filter: FilterOn): string {
        return `${this.idPrefix()}-filter-${filter.id}`;
    }

    /** Takes a filter off; focus goes to the chip in its place, or with none left, Filters. */
    protected takeOff(filter: FilterOn) {
        const at = this.on().indexOf(filter);
        const left = this.on().filter((other) => other !== filter);
        filter.off();
        const next = left[at] ?? left.at(-1);
        if (next) {
            this.focus(this.chipId(next));
        } else {
            this.focusFilters();
        }
    }
}
