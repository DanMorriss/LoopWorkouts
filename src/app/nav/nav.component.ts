import { Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { WorkoutStore } from '../shared/state/workout-store.service';
import { injectCurrentUrl, isOnPage } from '../shared/navigation/current-url';
import { TABS } from './tab-bar/tabs';
import { WorkoutProgressComponent } from './workout-progress/workout-progress.component';
import { WorkoutMorph } from './workout-morph';
import { IconComponent } from '../shared/components/icon/icon.component';
import { SkipToTabsComponent } from './tab-bar/skip-to-tabs.component';

/** A title longer than this (letters) is set smaller, to fit a phone's bar. */
const LONG_TITLE = 19;

/** Where the workout page's back link goes if it was opened straight from an address. */
const FALLBACK = '/library';

/**
 * The header, on the workout page only: the workout's title in the bar of how much of it is
 * done (WorkoutProgressComponent), and a ⌄ link at the top left back to the page you came
 * from, as that page has no tab bar, leaving the workout running in the bar above the tabs
 * (RunBarComponent). Other pages have their own bar at the top (TopBarComponent), with the
 * app's name left only as the heading over the page's own for a screen reader; getting about
 * is the tab bar's job (TabBarComponent), with Skip to tabs first, for a keyboard.
 */
@Component({
    selector: 'app-nav',
    imports: [IconComponent, NgTemplateOutlet, SkipToTabsComponent, WorkoutProgressComponent],
    templateUrl: './nav.component.html',
    styleUrl: './nav.component.scss',
})
export class NavComponent {
    private readonly activeWorkout = inject(WorkoutStore).activeWorkout;
    private readonly url = injectCurrentUrl();
    protected readonly morph = inject(WorkoutMorph);

    protected readonly onWorkoutPage = computed(() => isOnPage(this.url(), '/workout'));

    /**
     * The last page other than the workout. Kept from every navigation as it happens, as the
     * back link that reads it is only there once you're on the workout page.
     */
    private readonly lastPage = toSignal(
        inject(Router).events.pipe(
            filter((event) => event instanceof NavigationEnd),
            map((event) => event.urlAfterRedirects),
            filter((url) => !isOnPage(url, '/workout'))
        ),
        // Before the first navigation the address is just "/"
        {
            initialValue:
                this.url() === '/' || isOnPage(this.url(), '/workout') ? FALLBACK : this.url(),
        }
    );
    /** The back link's place and name, e.g. "/history" and "Back to Progress". */
    protected readonly back = computed(() => {
        const url = this.lastPage();
        const tab = TABS.find(
            (tab) => isOnPage(url, tab.path) || tab.holds.some((path) => isOnPage(url, path))
        );
        return {
            url,
            label: `Back to ${tab?.label ?? 'Workouts'}`,
        };
    });

    protected readonly longTitle = LONG_TITLE;
    /** A workout's going, so there's how much of it is done to show. */
    protected readonly running = computed(() => !!this.activeWorkout());
    /** On the workout page, the running workout's title (if it has one); otherwise empty. */
    protected readonly workoutTitle = computed(() =>
        this.onWorkoutPage() ? (this.activeWorkout()?.title.trim() ?? '') : ''
    );
}
