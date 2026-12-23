import { Component, computed, inject, output } from '@angular/core';
import { PUSH_PULL_CHOICES } from '../../models/push-pull';
import { WORKOUT_PLACE_CHOICES } from '../../models/workout-filter';
import { WORKOUT_LENGTH_CHOICES } from '../../models/workout-length';
import { FilterChoicesComponent } from '../../shared/components/filter-choices/filter-choices.component';
import { FilterSheetComponent } from '../../shared/components/filter-sheet/filter-sheet.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { LibraryFilters, WORKOUT_KIND_CHOICES } from '../library-filters.service';
import { StretchSlideDirective } from '../../shared/stretch-slide.directive';

/**
 * Every filter on the Workouts page but its search (LIB-8, LIB-10), in one sheet: which kind of
 * workout, Favourites and My own, where, how long, and push or pull, over the muscles and Only what I have (FilterSheetComponent).
 */
@Component({
    selector: 'app-library-filters-sheet',
    imports: [StretchSlideDirective, FilterChoicesComponent, FilterSheetComponent, IconComponent],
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
            <app-filter-choices
                heading="Where"
                [choices]="places"
                [one]="true"
                [(selected)]="filters.place"
            />
            <app-filter-choices
                heading="How long"
                [choices]="lengths"
                [(selected)]="filters.lengths"
            />
            <app-filter-choices
                heading="Push or pull"
                [choices]="pushPull"
                [(selected)]="filters.pushPull"
            />
        </app-filter-sheet>
    `,
    styles: `
        @use 'chip' as *;

        .filters-sheet__row {
            @include chips-row;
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
    protected readonly places = WORKOUT_PLACE_CHOICES;
    protected readonly lengths = WORKOUT_LENGTH_CHOICES;
    protected readonly pushPull = PUSH_PULL_CHOICES;
    protected readonly chosenKind = computed(() =>
        this.kinds.findIndex((kind) => kind.value === this.filters.kind())
    );
}
