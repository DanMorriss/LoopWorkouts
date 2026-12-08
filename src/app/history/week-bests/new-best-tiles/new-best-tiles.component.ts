import { formatDate } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
    CarouselComponent,
    SlideDirective,
} from '../../../shared/components/carousel/carousel.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { recentDayName } from '../../history-format';
import { WeekBestOf } from '../../week-rows';

/**
 * The new bests set this week (PRG-13): a tile for each, swiped between, with what it is, its
 * record as the big number, what it beat, and its exercise and the day it was set ("Today",
 * "Yesterday", or the day of the week, as it's within 7 days), going to the exercise's page. The
 * carousel's dots say which is shown.
 */
@Component({
    selector: 'app-new-best-tiles',
    imports: [CarouselComponent, SlideDirective, RouterLink, IconComponent],
    template: `
        <app-carousel label="New bests" itemName="Best">
            @for (best of tiles(); track best.path + best.label) {
                <ng-template appSlide>
                    <a
                        class="bests__tile"
                        [routerLink]="best.path"
                        [queryParams]="{ from: 'progress' }"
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
                </ng-template>
            }
        </app-carousel>
    `,
    styleUrl: './new-best-tiles.component.scss',
})
export class NewBestTilesComponent {
    readonly bests = input.required<WeekBestOf[]>();

    private readonly locale = inject(LOCALE_ID);
    private readonly now = Date.now();
    protected readonly tiles = computed(() =>
        this.bests().map((best) => ({
            ...best,
            when: recentDayName(best.at, this.now) ?? formatDate(best.at, 'EEEE', this.locale),
        }))
    );
}
