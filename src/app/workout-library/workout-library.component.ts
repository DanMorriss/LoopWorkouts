import { PageSlide } from '../shared/navigation/page-slide';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Workout } from '../models/workout';
import { WorkoutCardComponent } from './workout-card/workout-card.component';
import { FavouriteChange } from './favourite-button/favourite-change';
import { LibraryFilters } from './library-filters.service';
import { LibraryFiltersSheetComponent } from './library-filters/library-filters-sheet.component';
import { FilterBarComponent } from '../shared/components/filter-bar/filter-bar.component';
import { AddToPlanDialogComponent } from '../shared/components/add-to-plan-dialog/add-to-plan-dialog.component';
import { changeSmoothly } from '../shared/layout-change';
import { injectPlanOnDays } from '../shared/plan-on-days';
import { injectStartWorkout } from '../shared/run/start-workout';
import { injectPrefersReducedMotion } from '../shared/reduced-motion';
import { editUrl, MakeCopy } from '../shared/state/make-copy.service';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { Favourites } from '../shared/state/favourites.service';
import { UndoService } from '../shared/undo/undo.service';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { IconComponent } from '../shared/components/icon/icon.component';

/**
 * Every workout, yours and the ready-made ones (LIB-6), together, A to Z, with those of only
 * stretches after the rest (LIB-10). Arriving from Create's Save, `?saved=<id>` highlights that workout and brings it into view (BLD-15). Back
 * from a workout's details, `?details=<id>` puts focus back on its card.
 */
@Component({
    selector: 'app-workout-library',
    templateUrl: './workout-library.component.html',
    styleUrl: './workout-library.component.scss',
    imports: [
        TopBarComponent,
        AddToPlanDialogComponent,
        FilterBarComponent,
        LibraryFiltersSheetComponent,
        IconComponent,
        WorkoutCardComponent,
    ],
    providers: [{ provide: FavouriteChange, useExisting: WorkoutLibraryComponent }],
})
export class WorkoutLibraryComponent implements FavouriteChange {
    workoutStore = inject(WorkoutStore);
    router = inject(Router);
    private host = inject<ElementRef<HTMLElement>>(ElementRef);
    private injector = inject(Injector);
    private readonly undo = inject(UndoService);
    private readonly makeCopy = inject(MakeCopy);
    private readonly favourites = inject(Favourites);
    protected readonly slide = inject(PageSlide);
    protected readonly filters = inject(LibraryFilters);
    /** Whether the Filters sheet is open. */
    protected readonly filtersOpen = signal(false);
    protected readonly filterBar = viewChild.required(FilterBarComponent);
    protected openWorkoutMenuId = signal<string | null>(null);
    /** What screen readers hear once a workout's saved. */
    protected readonly announcement = signal('');
    private readonly reducedMotion = injectPrefersReducedMotion();
    /** The workout just saved in Create, if arriving from there. */
    protected readonly highlightedId = signal<string | null>(null);

    constructor() {
        const params = inject(ActivatedRoute).snapshot.queryParamMap;
        const id = params.get('saved');
        const workout = id ? this.workoutStore.findWorkoutById(id) : null;
        if (workout) {
            // Just saved, it's shown, whatever the list was cut down to
            if (!this.filters.shown().includes(workout)) {
                this.filters.clear();
            }
            const name = workout.title.trim() || 'Untitled workout';
            this.highlightedId.set(workout.id);
            this.bringIntoView(workout.id, `Saved ${name}`);
        }
        // A ready-made one's card is there once they've loaded, which they may not have yet
        const details = params.get('details');
        if (details) {
            const focusCard = () =>
                this.focusAfterRender(
                    `[data-workout="${CSS.escape(details)}"] .workout-card__open`
                );
            if (this.workoutStore.findAnyWorkout(details)) {
                focusCard();
            } else {
                void this.workoutStore.loadReadyMade().then(focusCard);
            }
        }
    }

    /** Whether you've any of your own, or only the ready-made ones yet. */
    protected readonly hasOwn = computed(() => this.workoutStore.workouts().length > 0);

    /**
     * Deletes a workout straight away, and offers to put it back (UndoService) rather than
     * asking first. Undo puts it back where it was, with focus on its menu.
     */
    deleteWorkout(workout: Workout) {
        const index = this.workoutStore.workouts().findIndex((w) => w.id === workout.id);
        // The cards after it close up the gap, and open it again on Undo, rather than jumping
        this.smoothChange(() => this.workoutStore.deleteWorkout(workout.id));
        this.openWorkoutMenuId.set(null);
        const name = workout.title.trim();
        this.undo.offerUndo({
            message: name ? `Deleted "${name}"` : 'Deleted a workout',
            undo: () => {
                this.smoothChange(() => this.workoutStore.restoreWorkout(workout, index));
                this.focusAfterRender(`[data-menu-for="${workout.id}"]`);
            },
            dismissed: () => this.focusAfterRender('.library-add-button'),
        });
    }

    /**
     * A heart pressed, which moves its workout to or from Yours: the card slides away from
     * where it was to its new place, the cards after it closing up, while the card before it
     * stays where it is on screen, so the list doesn't jump and the place isn't lost. A card
     * drawn afresh in its new list takes focus from under its heart, so focus goes to the
     * card that takes its place, and screen readers hear where it went.
     */
    around(id: string, change: () => void) {
        const cards = [...this.host.nativeElement.querySelectorAll<HTMLElement>('.workout-card')];
        const at = cards.findIndex((card) => card.dataset['workout'] === id);
        const card = cards[at];
        const hadFocus = card?.contains(document.activeElement) ?? false;
        const favourite = !this.favourites.ids().has(id);
        changeSmoothly(this.host.nativeElement, '.workout-card', this.injector, change, {
            key: (element) => (element as HTMLElement).dataset['workout'],
            anchor: cards[at - 1] ?? cards[at + 1],
        });
        afterNextRender(
            () => {
                if (!card || card.isConnected) {
                    return; // Where it was, as a workout of only stretches stays (LIB-10)
                }
                const name = this.workoutStore.findAnyWorkout(id)?.title.trim() || 'Workout';
                this.announcement.set(
                    favourite
                        ? `${name} is a favourite, under Yours`
                        : `${name} is no longer a favourite`
                );
                const next = cards[at + 1] ?? cards[at - 1];
                if (hadFocus) {
                    (
                        next?.querySelector<HTMLElement>('.favourite-button') ??
                        this.host.nativeElement.querySelector<HTMLElement>('.library-add-button')
                    )?.focus({ preventScroll: true });
                }
            },
            { injector: this.injector }
        );
    }

    /** Clears the search and filters; focus goes to Filters, as Clear all goes with them. */
    protected clearFilters() {
        this.filters.clear();
        this.filterBar().focusFilters();
    }

    /** A click anywhere else on the page closes an open card's options. */
    closeWorkoutMenus() {
        this.openWorkoutMenuId.set(null);
    }

    toggleWorkoutMenu(workoutId: string) {
        this.openWorkoutMenuId.update((currentMenuId) =>
            currentMenuId === workoutId ? null : workoutId
        );
    }

    closeWorkoutMenu(workoutId: string) {
        if (this.openWorkoutMenuId() !== workoutId) {
            return;
        }
        this.openWorkoutMenuId.set(null);
        this.focusAfterRender(`[data-menu-for="${workoutId}"]`);
    }

    /** Makes a change to the list, with the cards sliding to their new places. */
    private smoothChange(change: () => void) {
        changeSmoothly(this.host.nativeElement, '.workout-card', this.injector, change);
    }

    /**
     * Scrolls a workout to the middle of the screen, with focus on its card to start it, and
     * says so: once the live region is on the page, as one filled before it isn't heard.
     */
    private bringIntoView(id: string, announcement: string) {
        const card = () =>
            this.host.nativeElement.querySelector<HTMLElement>(`[data-workout="${id}"]`);
        afterNextRender(
            () => {
                card()
                    ?.querySelector<HTMLElement>('.workout-card__start')
                    ?.focus({ preventScroll: true });
                this.announcement.set(announcement);
            },
            { injector: this.injector }
        );
        // Scrolled once the ready-made workouts are in the list too, as they can push it down,
        // and two frames on, as the page slide scrolls the page to its top just after rendering
        void this.workoutStore.loadReadyMade().then(() =>
            requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                    card()?.scrollIntoView({
                        block: 'center',
                        behavior: this.reducedMotion() ? 'auto' : 'smooth',
                    })
                )
            )
        );
    }

    // The element that had focus is removed when a menu closes or a page changes,
    // so move focus somewhere sensible instead of losing it to the page
    private focusAfterRender(selector: string) {
        afterNextRender(
            () => {
                this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus();
            },
            { injector: this.injector }
        );
    }

    readonly startWorkout = injectStartWorkout();

    navigateToCreateWorkout() {
        this.slide.navigate('/setup', 'in');
    }

    navigateToEditWorkout(workout: Workout) {
        this.openWorkoutMenuId.set(null);
        this.slide.navigate(editUrl(workout), 'in');
    }

    /** The workout whose Add to plan dialog is open, from its card's options. */
    protected readonly planning = signal<Workout | null>(null);
    private readonly planOnDays = injectPlanOnDays();

    planWorkout(workout: Workout) {
        this.openWorkoutMenuId.set(null);
        this.planning.set(workout);
    }

    /** Plans it on the days chosen, with Undo, focus coming back to its card's ⋮. */
    planOn(workout: Workout, days: number[]) {
        this.planning.set(null);
        this.planOnDays(workout, days, `workout-menu-${workout.id}`);
    }

    closePlanning(workout: Workout) {
        this.planning.set(null);
        this.focusAfterRender(`[data-menu-for="${CSS.escape(workout.id)}"]`);
    }

    /** Make a copy of a workout, yours or ready-made, and open the copy in Create. */
    copyWorkout(workout: Workout) {
        const copy = this.makeCopy.of(workout.id);
        if (copy) {
            this.navigateToEditWorkout(copy);
        }
    }
}
