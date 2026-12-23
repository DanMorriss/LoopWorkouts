import { Component, computed, inject, output } from '@angular/core';
import { FilterSheetComponent } from '../../shared/components/filter-sheet/filter-sheet.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { LibraryFilters, WORKOUT_KIND_CHOICES } from '../library-filters.service';
import { StretchSlideDirective } from '../../shared/stretch-slide.directive';

/**
 * Every filter on the Workouts page but its search (LIB-8, LIB-10), in one sheet: which kind of
 * workout, Favourites and My own, over the muscles and Only what I have (FilterSheetComponent).
 */
@Component({
    selector: 'app-library-filters-sheet',
    imports: [StretchSlideDirective, FilterSheetComponent, IconComponent],
    template: `
        <app-filter-sheet
            idPrefix="library"
            things="Workouts"
            thing="workout"
            [count]="filters.shown().length"
            [none]="filters.shownCount() ?? ''"
            [clearable]="filters.on().length > 0"
            [(muscles)]="filters.muscles"
            (cleared)="filters.clearFilters()"
            (closed)="closed.emit()"
        >
            <fieldset class="segmented">
                <legend class="sr-only">Show</legend>
                <div class="segmented__options" [style.--count]="kinds.length">
                    <span
                        class="segmented__thumb"
                        [appStretchSlide]="chosenKind()"
                        aria-hidden="true"
                    ></span>
                    @for (kind of kinds; track kind.value; let i = $index) {
                        <label
                            class="segmented__option"
                            [class.segmented__option--chosen]="i === chosenKind()"
                        >
                            <input
                                type="radio"
                                name="libraryKind"
                                class="segmented__input"
                                [value]="kind.value"
                                [checked]="filters.kind() === kind.value"
                                (change)="filters.setKind(kind.value)"
                            />
                            <span class="segmented__label">{{ kind.label }}</span>
                        </label>
                    }
                </div>
            </fieldset>
            <div class="filters-sheet__row">
                <button
                    type="button"
                    class="filters-sheet__chip"
                    [attr.aria-pressed]="filters.favourites()"
                    (click)="filters.favourites.set(!filters.favourites())"
                >
                    <app-icon
                        class="filters-sheet__chip-icon"
                        [class.icon-outline]="!filters.favourites()"
                    >
                        favorite
                    </app-icon>
                    Favourites
                </button>
                <button
                    type="button"
                    class="filters-sheet__chip"
                    [attr.aria-pressed]="filters.mine()"
                    (click)="filters.mine.set(!filters.mine())"
                >
                    My own
                </button>
            </div>
        </app-filter-sheet>
    `,
    styles: `
        @use 'chip' as *;

        .filters-sheet__row {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem 0.4rem;
            margin-top: 0.75rem;
        }

        .filters-sheet__chip {
            @include chip;
        }

        .filters-sheet__chip-icon {
            @include chip-icon;
        }
    `,
})
export class LibraryFiltersSheetComponent {
    readonly closed = output<void>();

    protected readonly filters = inject(LibraryFilters);
    protected readonly kinds = WORKOUT_KIND_CHOICES;
    protected readonly chosenKind = computed(() =>
        this.kinds.findIndex((kind) => kind.value === this.filters.kind())
    );
}
