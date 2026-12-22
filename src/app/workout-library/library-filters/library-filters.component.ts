import { Component, inject, signal } from '@angular/core';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { SearchFieldComponent } from '../../shared/components/search-field/search-field.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { FilterOn, LibraryFilters } from '../library-filters.service';
import { LibraryFiltersSheetComponent } from './library-filters-sheet.component';

/**
 * Over the Workouts page's cards: the search, with a Filters button beside it that opens the
 * rest in a sheet (LibraryFiltersSheetComponent), so the cards start high on a phone. Under
 * them, a chip for each filter that's on, pressed to take it off.
 */
@Component({
    selector: 'app-library-filters',
    imports: [IconComponent, LibraryFiltersSheetComponent, SearchFieldComponent],
    template: `
        <div class="library-filters__row">
            <app-search-field
                class="library-filters__search"
                inputId="library-search"
                placeholder="Name or exercise"
                [labelHidden]="true"
                [(value)]="filters.query"
            />
            <button
                type="button"
                id="library-filters-open"
                class="btn-pill library-filters__open"
                [class.library-filters__open--on]="filters.on().length"
                aria-haspopup="dialog"
                (click)="open.set(true)"
            >
                <app-icon>tune</app-icon>
                Filters
                @if (filters.on().length; as count) {
                    <span class="library-filters__count"
                        >{{ count }}<span class="sr-only"> on</span></span
                    >
                }
            </button>
        </div>
        @if (filters.on().length) {
            <ul class="library-filters__on" aria-label="Filters on">
                @for (filter of filters.on(); track filter.id) {
                    <li>
                        <button
                            type="button"
                            class="library-filters__chip"
                            [id]="chipId(filter)"
                            (click)="takeOff(filter)"
                        >
                            <span class="sr-only">Remove filter: </span>{{ filter.label }}
                            <app-icon class="library-filters__chip-icon">close</app-icon>
                        </button>
                    </li>
                }
            </ul>
        }
        @if (open()) {
            <app-library-filters-sheet animate.leave="dialog-leave" (closed)="close()" />
        }
    `,
    styles: `
        @use 'chip' as *;

        :host {
            display: block;
        }

        // The button drops under the search where they don't fit side by side (large text)
        .library-filters__row {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
        }

        .library-filters__search {
            flex: 1 1 9rem;
            min-width: 0;
        }

        .library-filters__open {
            background: var(--control);
        }

        .library-filters__open--on {
            @include chip-picked;
        }

        .library-filters__count {
            min-width: 1.3rem;
            padding: 0 0.3rem;
            border-radius: 999px;
            background: var(--glow-text);
            color: var(--page-bg);
            font-size: 0.8rem;
            font-weight: 600;
            line-height: 1.3rem;
            text-align: center;
        }

        // Far enough apart for each chip's 44px to a finger
        .library-filters__on {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem 0.4rem;
            margin: 0.75rem 0 0;
            padding: 0;
            list-style: none;
        }

        .library-filters__chip {
            @include chip;
            @include chip-picked;
        }

        .library-filters__chip-icon {
            @include chip-icon;
        }
    `,
})
export class LibraryFiltersComponent {
    protected readonly filters = inject(LibraryFilters);
    protected readonly open = signal(false);
    private readonly focus = injectFocusAfterRender();

    protected chipId(filter: FilterOn): string {
        return `library-filter-${filter.id}`;
    }

    /** Takes a filter off; focus goes to the chip in its place, or with none left, Filters. */
    protected takeOff(filter: FilterOn) {
        const at = this.filters.on().indexOf(filter);
        filter.off();
        const left = this.filters.on();
        const next = left[at] ?? left.at(-1);
        this.focus(next ? this.chipId(next) : 'library-filters-open');
    }

    protected close() {
        this.open.set(false);
        this.focus('library-filters-open');
    }
}
