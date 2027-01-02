import { DatePipe } from '@angular/common';
import { Component, computed, input, linkedSignal } from '@angular/core';
import { chartKeyMove } from '../../../../shared/chart-keys';
import { injectSeen } from '../../../../shared/seen';
import { dateFormatFor } from '../../../progress-format';
import { ProgressTooltipComponent } from '../progress-tooltip/progress-tooltip.component';
import {
    BOTTOM,
    ChartDates,
    ChartPoint,
    ChartTick,
    HEIGHT,
    LEFT,
    RIGHT,
    WIDTH,
} from './chart-area';

/**
 * The chart of an exercise's progress (PRG-4): a dot for each workout and a line through them.
 * Its values can be read by hovering, or by stepping through them with the arrow keys. The
 * first time it's on screen it draws itself, from the first workout to the latest, each dot
 * popping in as the line gets to it, and a latest that's a new best sends out a ring. With
 * reduced motion it's simply there.
 */
@Component({
    selector: 'app-progress-chart',
    imports: [DatePipe, ProgressTooltipComponent],
    templateUrl: './progress-chart.component.html',
    styleUrl: './progress-chart.component.scss',
})
export class ProgressChartComponent {
    /** Starts its ids; `<id>-chart` is the title over it. */
    readonly id = input.required<string>();
    /** The workouts, oldest first, at least one. */
    readonly points = input.required<ChartPoint[]>();
    readonly ticks = input.required<ChartTick[]>();
    readonly dates = input.required<ChartDates | null>();
    /** e.g. "the last 4 weeks". */
    readonly rangeSpoken = input.required<string>();
    /** Whether the latest of them set a new best. */
    readonly newBest = input(false);

    protected readonly width = WIDTH;
    protected readonly height = HEIGHT;
    protected readonly left = LEFT;
    protected readonly right = RIGHT;
    protected readonly bottom = BOTTOM;
    protected readonly dateFormat = dateFormatFor;
    protected readonly seen = injectSeen(0.4);

    protected readonly line = computed(() =>
        this.points()
            .map((point, i) => `${i === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
            .join(' ')
    );

    /** The workout being looked at, by hover or the arrow keys; it starts again on a new range. */
    protected readonly active = linkedSignal<ChartPoint[], number | null>({
        source: this.points,
        computation: () => null,
    });
    protected readonly activePoint = computed(() => {
        const active = this.active();
        return active === null ? null : (this.points()[active] ?? null);
    });

    /**
     * When the line gets to each dot, as a share of the time it takes to draw (0 to 1): how far
     * across it is, by the line's easing (1 - (1 - t)³, in the styles) the other way round.
     */
    protected readonly reached = computed(() => {
        const points = this.points();
        const first = points[0].x;
        const across = points[points.length - 1].x - first;
        return points.map(({ x }) => (across ? 1 - Math.cbrt(1 - (x - first) / across) : 0));
    });

    /** The point nearest the pointer, from the moment it's pressed (a tap, too) as it moves. */
    protected onPointerMove(event: PointerEvent) {
        const svg = event.currentTarget as SVGSVGElement;
        const box = svg.getBoundingClientRect();
        if (box.width === 0) {
            return;
        }
        const x = ((event.clientX - box.left) / box.width) * WIDTH;
        this.active.set(this.nearest(x));
    }

    protected onKeydown(event: KeyboardEvent) {
        const moved = chartKeyMove(event.key, this.active(), this.points().length);
        if (moved !== null) {
            event.preventDefault();
            this.active.set(moved);
        }
    }

    /** Focusing the chart starts on the latest workout. */
    protected onFocus() {
        if (this.active() === null && this.points().length > 0) {
            this.active.set(this.points().length - 1);
        }
    }

    private nearest(x: number): number | null {
        let best: number | null = null;
        this.points().forEach((point, i) => {
            if (best === null || Math.abs(point.x - x) < Math.abs(this.points()[best].x - x)) {
                best = i;
            }
        });
        return best;
    }
}
