import { Component, computed, inject, output } from '@angular/core';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { EquipmentFilterComponent } from '../../shared/components/equipment-filter/equipment-filter.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { MuscleChipsComponent } from '../../shared/components/muscle-chips/muscle-chips.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { counted } from '../../shared/format-count';
import { LibraryFilters, WORKOUT_KIND_CHOICES } from '../library-filters.service';

/**
 * Every filter on the Workouts page but its search (LIB-8, LIB-10), in one sheet: which kind of
 * workout, Favourites, My own, the muscles and Only what I have. Each works as it's picked,
 * with how many workouts that leaves on the button at the foot, which only closes the sheet,
 * as every way of closing it keeps what's picked.
 */
@Component({
    selector: 'app-library-filters-sheet',
    imports: [DialogComponent, EquipmentFilterComponent, IconComponent, MuscleChipsComponent],
    template: `
        <app-dialog labelledBy="library-filters-title" (closed)="closed.emit()">
            <div class="filters-sheet__top">
                <h2 id="library-filters-title" class="filters-sheet__title">Filters</h2>
                @if (filters.on().length) {
                    <button type="button" class="filters-sheet__clear" (click)="clear()">
                        Clear all
                    </button>
                }
            </div>
            <fieldset class="segmented">
                <legend class="sr-only">Show</legend>
                <div
                    class="segmented__options"
                    [style.--count]="kinds.length"
                    [style.--chosen]="chosenKind()"
                >
                    <span class="segmented__thumb" aria-hidden="true"></span>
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
            <h3 class="filters-sheet__heading">Main muscle</h3>
            <app-muscle-chips [wraps]="true" [(selected)]="filters.muscles" />
            <app-equipment-filter class="filters-sheet__kit" idPrefix="library" things="Workouts" />
            <p class="sr-only" role="status">{{ found() }}</p>
            @if (filters.shown().length) {
                <button
                    dialogActions
                    type="button"
                    class="btn-main filters-sheet__show"
                    (click)="closed.emit()"
                >
                    Show {{ found() }}
                </button>
            } @else {
                <p dialogActions class="filters-sheet__none" aria-hidden="true">{{ found() }}</p>
            }
        </app-dialog>
    `,
    styles: `
        @use 'chip' as *;
        @use 'interaction' as *;
        @use 'type' as *;

        .filters-sheet__top {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 0 0.75rem;
            min-height: 44px;
            margin-bottom: 0.5rem;
        }

        .filters-sheet__title {
            @include dialog-title;
            margin: 0;
        }

        .filters-sheet__clear {
            @include link-button;
        }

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

        .filters-sheet__heading {
            margin: 1rem 0 0.25rem;
            color: var(--text-muted);
            font-size: 0.85rem;
            font-weight: 400;
        }

        .filters-sheet__kit {
            margin-top: 0.75rem;
        }

        // In the button's place, as tall, so the sheet doesn't jump as the last one goes
        .filters-sheet__none {
            display: flex;
            align-items: center;
            min-height: 52px;
            margin: 0;
            color: var(--text);
            text-align: center;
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
    /** "10 workouts", or with none, what the page says: "No workouts match". */
    protected readonly found = computed(() => {
        const shown = this.filters.shown().length;
        return shown ? counted(shown, 'workout') : (this.filters.shownCount() ?? '');
    });
    private readonly focus = injectFocusAfterRender();

    /** Takes every filter off, leaving the search; focus goes to the title, as Clear all goes. */
    protected clear() {
        this.filters.clearFilters();
        this.focus('library-filters-title');
    }
}
