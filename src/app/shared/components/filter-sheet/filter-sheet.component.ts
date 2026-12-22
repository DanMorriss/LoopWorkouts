import { Component, computed, input, model, output } from '@angular/core';
import { MuscleGroup } from '../../../models/exercise';
import { injectFocusAfterRender } from '../../focus-after-render';
import { counted } from '../../format-count';
import { DialogComponent } from '../dialog/dialog.component';
import { EquipmentFilterComponent } from '../equipment-filter/equipment-filter.component';
import { MuscleChipsComponent } from '../muscle-chips/muscle-chips.component';

/**
 * The sheet a page's Filters button opens (FilterBarComponent): the main muscles and Only what
 * I have, with the page's own filters over them, and anything marked `afterMuscles` between.
 * Each works as it's picked, with how many that leaves on the button at the foot, which only
 * closes the sheet, as every way of closing it keeps what's picked. Where it's used, it has
 * animate.leave="dialog-leave".
 */
@Component({
    selector: 'app-filter-sheet',
    imports: [DialogComponent, EquipmentFilterComponent, MuscleChipsComponent],
    template: `
        <app-dialog [labelledBy]="titleId()" (closed)="closed.emit()">
            <div class="filter-sheet__top">
                <h2 [id]="titleId()" class="filter-sheet__title">Filters</h2>
                @if (clearable()) {
                    <button type="button" class="filter-sheet__clear" (click)="clear()">
                        Clear all
                    </button>
                }
            </div>
            <ng-content />
            <h3 class="filter-sheet__heading">Main muscle</h3>
            <app-muscle-chips [wraps]="true" [(selected)]="muscles" />
            <ng-content select="[afterMuscles]" />
            <app-equipment-filter
                class="filter-sheet__kit"
                [idPrefix]="idPrefix()"
                [things]="things()"
            />
            <p class="sr-only" role="status">{{ found() }}</p>
            @if (count()) {
                <button dialogActions type="button" class="btn-main" (click)="closed.emit()">
                    Show {{ found() }}
                </button>
            } @else {
                <p dialogActions class="filter-sheet__none" aria-hidden="true">{{ found() }}</p>
            }
        </app-dialog>
    `,
    styleUrl: './filter-sheet.component.scss',
})
export class FilterSheetComponent {
    /** Starts its ids, which must be unique on the page: the bar's, "library". */
    readonly idPrefix = input.required<string>();
    /** What it filters, for the equipment's hint: "Exercises", "Workouts". */
    readonly things = input.required<string>();
    /** One of them, for how many are left: "workout". */
    readonly thing = input.required<string>();
    /** How many are left. */
    readonly count = input.required<number>();
    /** What it says with none left: "No workouts match". */
    readonly none = input.required<string>();
    /** Whether any filter's on, for Clear all. */
    readonly clearable = input.required<boolean>();
    readonly muscles = model.required<MuscleGroup[]>();
    /** Clear all, which takes off every filter, and leaves the search. */
    readonly cleared = output<void>();
    readonly closed = output<void>();

    protected readonly titleId = computed(() => `${this.idPrefix()}-filters-title`);
    protected readonly found = computed(() =>
        this.count() ? counted(this.count(), this.thing()) : this.none()
    );
    private readonly focus = injectFocusAfterRender();

    /** Focus goes to the title, as Clear all goes with the filters. */
    protected clear() {
        this.cleared.emit();
        this.focus(this.titleId());
    }
}
