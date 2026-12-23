import { formatDate } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { PageSlide } from '../../../shared/navigation/page-slide';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { recentDayName } from '../../history-format';
import { WeekBestOf } from '../../week-rows';

/**
 * The new bests set this week (PRG-13): a tile for each, one under another, with what it is, its
 * record as the big number, what it beat, and its exercise and the day it was set ("Today",
 * "Yesterday", or the day of the week, as it's within 7 days), going to the exercise's page,
 * which comes back here.
 */
@Component({
    selector: 'app-new-best-tiles',
    imports: [IconComponent],
    template: `
        <ul class="bests" aria-label="New bests">
            @for (best of tiles(); track best.path + best.label) {
                <li>
                    <a
                        class="bests__tile"
                        [href]="best.url"
                        (click)="slide.follow($event, best.url, 'in')"
                    >
                        <span class="bests__label" aria-hidden="true">{{ best.label }}</span>
                        <span class="bests__value" aria-hidden="true">{{ best.text }}</span>
                        @if (best.was) {
                            <span class="bests__was" aria-hidden="true">{{ best.was }}</span>
                        }
                        <span class="bests__name" aria-hidden="true"
                            >{{ best.name }} · {{ best.when }}</span
                        >
                        <span class="sr-only"
                            >{{ best.spoken }}, {{ best.name }}, {{ best.when }}</span
                        >
                        <app-icon class="bests__chevron">chevron_right</app-icon>
                    </a>
                </li>
            }
        </ul>
    `,
    styleUrl: './new-best-tiles.component.scss',
})
export class NewBestTilesComponent {
    readonly bests = input.required<WeekBestOf[]>();

    protected readonly slide = inject(PageSlide);
    private readonly locale = inject(LOCALE_ID);
    private readonly now = Date.now();
    protected readonly tiles = computed(() =>
        this.bests().map((best) => ({
            ...best,
            url: `${best.path}?from=bests`,
            when: recentDayName(best.at, this.now) ?? formatDate(best.at, 'EEEE', this.locale),
        }))
    );
}
