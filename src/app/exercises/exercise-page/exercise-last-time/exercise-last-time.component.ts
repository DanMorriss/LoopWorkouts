import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { sessionsByExercise } from '../../../models/progress';
import { HistoryStore } from '../../../shared/state/history-store.service';
import { SettingsStore } from '../../../shared/state/settings-store.service';
import { latestAndBest } from '../../progress-format';

/**
 * An exercise's latest sets and best (PRG-3) under its name on its page, once it's been done:
 * what there is to beat, at a glance, at rest, whichever of its tabs is chosen. Nothing before
 * it's been done. The details mid-workout (RUN-9) leave it out, to keep how to do it first.
 */
@Component({
    selector: 'app-exercise-last-time',
    imports: [DatePipe],
    template: `
        @if (summary(); as s) {
            <dl class="last-time">
                <div>
                    <dt>Last time</dt>
                    <dd>
                        <span class="last-time__figure" aria-hidden="true">{{ s.latest }}</span>
                        <span class="sr-only">{{ s.latestSpoken }}</span>
                        · {{ s.latestAt | date: s.dateFormat }}
                    </dd>
                </div>
                @if (s.best) {
                    <div>
                        <dt>Best</dt>
                        <dd class="last-time__figure">{{ s.best }}</dd>
                    </div>
                }
            </dl>
        }
    `,
    styleUrl: './exercise-last-time.component.scss',
})
export class ExerciseLastTimeComponent {
    private readonly history = inject(HistoryStore);
    private readonly settings = inject(SettingsStore);

    readonly exerciseId = input.required<string>();

    protected readonly summary = computed(() => {
        const sessions = sessionsByExercise(this.history.entries()).get(this.exerciseId());
        return sessions?.length ? latestAndBest(sessions, this.settings.weightUnit()) : null;
    });
}
