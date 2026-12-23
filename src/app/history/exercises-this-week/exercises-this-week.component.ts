import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { PageSlide } from '../../shared/navigation/page-slide';
import { injectWeekRows } from '../week-rows';

/**
 * Each exercise done in the last 7 days, on Progress (PRG-13), most sets first, then A to Z,
 * with a pip for each set and its reps (or time) and volume. Each links to its page, whose ‹ comes back with
 * `?exercise=<slug>`, which brings its row back into view and focuses it. The week's new bests
 * have a tab of their own (`WeekBestsComponent`).
 */
@Component({
    selector: 'app-exercises-this-week',
    imports: [IconComponent],
    templateUrl: './exercises-this-week.component.html',
    styleUrl: './exercises-this-week.component.scss',
})
export class ExercisesThisWeekComponent {
    private readonly week = injectWeekRows();
    protected readonly slide = inject(PageSlide);
    protected readonly rows = computed(() =>
        this.week.rows().map((row) => ({ ...row, url: `${row.path}?from=progress` }))
    );

    constructor() {
        // Back from an exercise's page: its row
        const back = inject(ActivatedRoute).snapshot.queryParamMap.get('exercise');
        if (this.rows().some((row) => row.slug === back)) {
            injectFocusAfterRender()(`week-${back}`);
        }
    }
}
