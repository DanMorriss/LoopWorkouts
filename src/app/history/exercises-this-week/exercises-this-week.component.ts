import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { formatVolume } from '../../exercises/progress-format';
import { WorkoutKind } from '../../models/workout-kind';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { KindSwitchComponent } from '../../shared/components/kind-switch/kind-switch.component';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { PageSlide } from '../../shared/navigation/page-slide';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { SummaryCard, SummaryCardsComponent } from '../summary-cards/summary-cards.component';
import { injectWeekRows } from '../week-rows';
import { SetPipsComponent } from './set-pips/set-pips.component';

const KINDS: readonly { value: WorkoutKind; label: string }[] = [
    { value: 'training', label: 'Exercises' },
    { value: 'stretches', label: 'Stretches' },
];

/**
 * Each exercise done in the last 7 days, on Progress (PRG-13), most sets first, then A to Z,
 * with a pip for each set and its reps (or time) and volume. Stretches are apart, under a switch
 * kept in the address (`?kind=stretches`), and what's listed is added up in cards at the top.
 * Each links to its page, whose ‹ comes back with `?exercise=<slug>`, which shows its kind,
 * brings its row back into view and focuses it. The week's new bests
 * have a tab of their own (`WeekBestsComponent`).
 */
@Component({
    selector: 'app-exercises-this-week',
    imports: [IconComponent, KindSwitchComponent, SetPipsComponent, SummaryCardsComponent],
    templateUrl: './exercises-this-week.component.html',
    styleUrl: './exercises-this-week.component.scss',
})
export class ExercisesThisWeekComponent {
    private readonly week = injectWeekRows();
    protected readonly slide = inject(PageSlide);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly settings = inject(SettingsStore);
    private readonly locale = inject(LOCALE_ID);

    protected readonly kinds = KINDS;
    protected readonly kind = signal<WorkoutKind>(
        this.route.snapshot.queryParamMap.get('kind') === 'stretches' ? 'stretches' : 'training'
    );
    protected readonly stretches = computed(() => this.kind() === 'stretches');
    /** Whether there's anything of either kind, to switch between. */
    protected readonly any = computed(() => this.week.rows().length > 0);
    protected readonly rows = computed(() =>
        this.week
            .rows()
            .filter((row) => row.stretch === this.stretches())
            .map((row) => ({ ...row, url: `${row.path}?from=progress` }))
    );

    /** What the rows add up to, each side's reps counted once, as the rows count them. */
    protected readonly summary = computed((): SummaryCard[] => {
        const weeks = this.rows().map((row) => row.week);
        const workouts = new Set(weeks.flatMap((week) => week.entryIds)).size;
        const reps = weeks.reduce((total, week) => total + week.reps, 0);
        const volume = weeks.reduce((total, week) => total + week.volume, 0);
        const one = this.stretches() ? 'Stretch' : 'Exercise';
        const many = this.stretches() ? 'Stretches' : 'Exercises';
        return [
            { label: weeks.length === 1 ? one : many, count: weeks.length },
            { label: workouts === 1 ? 'Workout' : 'Workouts', count: workouts },
            {
                label: reps === 1 ? 'Rep' : 'Reps',
                count: reps,
                text: reps.toLocaleString(this.locale),
            },
            {
                label: 'Weight lifted',
                count: volume,
                text: formatVolume(volume, this.settings.weightUnit(), this.locale),
            },
        ];
    });

    constructor() {
        // Back from an exercise's page: its row
        const back = this.route.snapshot.queryParamMap.get('exercise');
        const row = this.week.rows().find(({ slug }) => slug === back);
        if (row) {
            this.kind.set(row.stretch ? 'stretches' : 'training');
            injectFocusAfterRender()(`week-${back}`);
        }
    }

    /** Keeps the kind in the address, so the browser's Back from an exercise comes back to it. */
    protected setKind(kind: WorkoutKind) {
        this.kind.set(kind);
        void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { tab: 'exercises', kind: kind === 'stretches' ? kind : null },
            replaceUrl: true,
        });
    }
}
