import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { bestLines } from '../../exercises/progress-format';
import { exercisePath } from '../../models/exercise';
import { newBests, sessionsByExercise } from '../../models/progress';
import { ExerciseStore } from '../../shared/state/exercise-store.service';
import { PageSlide } from '../../shared/navigation/page-slide';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { ShownHistory } from '../shown-history';
import { injectWeekRows } from '../week-rows';
import { SummaryCard, SummaryCardsComponent } from '../summary-cards/summary-cards.component';
import { NewBestTilesComponent } from './new-best-tiles/new-best-tiles.component';

/** The kinds of best there are, as `bestLines()` names them, in the order they're counted. */
const KINDS = ['Most reps', 'Heaviest', 'Heaviest and most reps', 'Longest'];

/**
 * Progress's first tab: the new bests set in the last 7 days (PRG-13), each with what it
 * beat, as tiles, since beating your last time is what the app is for, under how many there are
 * of each kind. With none this week, the last one ever set, and where it was; with none ever, what sets one.
 */
@Component({
    selector: 'app-week-bests',
    imports: [DatePipe, NewBestTilesComponent, SummaryCardsComponent],
    template: `
        <section class="week-bests" aria-labelledby="week-bests-title">
            <h3 class="week-bests__title" id="week-bests-title">New bests this week</h3>
            @if (bests().length) {
                <app-summary-cards label="New bests of each kind" [cards]="summary()" />
                <app-new-best-tiles [bests]="bests()" />
            } @else {
                <p class="week-bests__none">
                    None in the last 7 days yet.
                    @if (lastBest(); as last) {
                        Your last:
                        <a
                            class="week-bests__last"
                            [href]="last.url"
                            (click)="slide.follow($event, last.url, 'in')"
                            >{{ last.name }} {{ last.text }}</a
                        >, {{ last.at | date: 'd MMM' }}.
                    } @else {
                        Beat your last time at an exercise and it shows here.
                    }
                </p>
            }
        </section>
    `,
    styleUrl: './week-bests.component.scss',
})
export class WeekBestsComponent {
    private readonly history = inject(ShownHistory);
    private readonly exercises = inject(ExerciseStore);
    private readonly settings = inject(SettingsStore);

    protected readonly slide = inject(PageSlide);
    protected readonly bests = injectWeekRows().bests;

    protected readonly summary = computed((): SummaryCard[] =>
        KINDS.map((label) => ({
            label,
            count: this.bests().filter((best) => best.label === label).length,
        }))
    );

    /** The latest best ever set that beat an earlier session, or null with none. */
    protected readonly lastBest = computed(() => {
        let last: { name: string; url: string; text: string; at: number } | null = null;
        for (const [exerciseId, sessions] of sessionsByExercise(this.history.entries())) {
            const exercise = this.exercises.byId(exerciseId);
            if (!exercise) {
                continue;
            }
            for (const line of bestLines(newBests(sessions), this.settings.weightUnit())) {
                if (!last || line.at > last.at) {
                    last = {
                        name: exercise.name,
                        url: `${exercisePath(exercise)}?from=bests`,
                        text: line.text,
                        at: line.at,
                    };
                }
            }
        }
        return last;
    });
}
