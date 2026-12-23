import { Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { inLastSevenDays } from '../models/history';
import { TopBarComponent } from '../nav/top-bar/top-bar.component';
import { SlideDirective } from '../shared/components/carousel/carousel.component';
import { SwipeTabsComponent } from '../shared/components/swipe-tabs/swipe-tabs.component';
import { ExercisesThisWeekComponent } from './exercises-this-week/exercises-this-week.component';
import { formatDuration } from './history-format';
import { LogComponent } from './log/log.component';
import { MusclesThisWeekComponent } from './muscles-this-week/muscles-this-week.component';
import { PROGRESS_TABS, tabFrom } from './progress-tabs';
import { ShownHistory } from './shown-history';
import { provideShownHistoryWithSample } from './shown-history-with-sample';
import { TimePerWeekComponent } from './time-per-week/time-per-week.component';
import { WeekBestsComponent } from './week-bests/week-bests.component';

/**
 * The Progress tab: the last seven days, then its own tabs, tapped or swiped between: the new
 * bests (PRG-13), the time per week (PRG-12), the muscles worked this week (PRG-6, PRG-8), the
 * exercises done this week (PRG-13), and the log, every workout done by day. It opens on the
 * bests; the tab chosen is kept in its address, so an exercise's page comes back to it. The
 * workout to do next is on Today and the workout summary, not here. Its address stays
 * /history, as links to a run in it use it.
 */
@Component({
    selector: 'app-history',
    imports: [
        ExercisesThisWeekComponent,
        LogComponent,
        MusclesThisWeekComponent,
        RouterLink,
        SlideDirective,
        SwipeTabsComponent,
        TimePerWeekComponent,
        TopBarComponent,
        WeekBestsComponent,
    ],
    templateUrl: './history.component.html',
    styleUrl: './history.component.scss',
    providers: [provideShownHistoryWithSample()],
})
export class HistoryComponent {
    /** What's listed: the history, or examples while the tour shows the page. */
    protected readonly shown = inject(ShownHistory);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly now = Date.now();

    private readonly params = toSignal(this.route.queryParamMap, {
        initialValue: this.route.snapshot.queryParamMap,
    });
    /** The tab chosen, by its place in PROGRESS_TABS. */
    protected readonly tab = linkedSignal(() => tabFrom(this.params()));

    /** Workouts and time spent over the last seven days. */
    protected readonly lastWeek = computed(() => {
        const recent = inLastSevenDays(this.shown.entries(), this.now);
        return {
            workouts: recent.length,
            time: formatDuration(recent.reduce((total, entry) => total + entry.activeSeconds, 0)),
        };
    });

    /** Shows a tab, in place of the page's address, so coming back to it comes back to the tab. */
    protected show(tab: number) {
        this.tab.set(tab);
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: tab === 0 ? {} : { tab: PROGRESS_TABS[tab] },
            replaceUrl: true,
        });
    }
}
