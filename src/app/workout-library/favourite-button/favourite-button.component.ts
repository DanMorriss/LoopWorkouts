import { Component, computed, inject, input } from '@angular/core';
import { Workout } from '../../models/workout';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { Favourites } from '../../shared/state/favourites.service';
import { FavouriteChange } from './favourite-change';

/**
 * A heart that marks a workout as a favourite, or not, to filter Workouts by: a toggle, so
 * screen readers hear "Favourite Legs day" and whether it's pressed.
 */
@Component({
    selector: 'app-favourite-button',
    imports: [IconComponent],
    host: { class: 'block' },
    template: `
        <button
            type="button"
            class="btn-icon favourite-button"
            [attr.aria-pressed]="on()"
            [attr.aria-label]="'Favourite ' + name()"
            (click)="$event.stopPropagation(); toggle()"
        >
            <app-icon [class.icon-outline]="!on()">favorite</app-icon>
        </button>
    `,
    styles: `
        // Red, as hearts are, so it isn't taken for the card's ▶ beside it
        .favourite-button[aria-pressed='true'] {
            color: var(--favourite);
        }
    `,
})
export class FavouriteButtonComponent {
    readonly workout = input.required<Workout>();

    private readonly favourites = inject(Favourites);
    private readonly page = inject(FavouriteChange, { optional: true });

    protected readonly on = computed(() => this.favourites.ids().has(this.workout().id));
    protected readonly name = computed(() => this.workout().title.trim() || 'workout');

    protected toggle() {
        const id = this.workout().id;
        const change = () => this.favourites.set(id, !this.on());
        if (this.page) {
            this.page.around(id, change);
        } else {
            change();
        }
    }
}
