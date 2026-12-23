import { Component, computed, inject } from '@angular/core';
import { bodyWeightHint } from '../../models/calories';
import { WeightUnit } from '../../models/weight';
import { WeightFieldComponent } from '../../shared/components/weight-field/weight-field.component';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { ChoiceFieldComponent } from '../choice-field/choice-field.component';
import { ConsentService } from '../consent.service';
import { YouPageComponent } from '../you-page/you-page.component';

/**
 * You → Weights: the unit you lift in (SET-4), your kettlebell's weight (PRG-14), shown when
 * you have one, and your body weight, for calories (CAL-2), which syncs only with its own
 * consent (CAL-6), under Sync and privacy.
 */
@Component({
    selector: 'app-weights',
    imports: [ChoiceFieldComponent, WeightFieldComponent, YouPageComponent],
    template: `
        <app-you-page heading="Weights">
            <!-- Weights are always saved in kg, so switching loses nothing -->
            <app-choice-field
                legend="Weight units"
                name="weightUnit"
                [options]="units"
                [value]="settings.weightUnit()"
                (valueChange)="settings.update({ weightUnit: $event })"
            />

            <!-- What every kettlebell workout starts at, for those with one -->
            @if (settings.hasKettlebell()) {
                <app-weight-field
                    class="weights__field"
                    kind="kettlebell"
                    describedBy="kettlebell-weight-hint"
                >
                    <span class="weights__name">My kettlebell</span>
                </app-weight-field>
                <p class="weights__hint" id="kettlebell-weight-hint">
                    Kettlebell workouts start at this
                </p>
            }

            <app-weight-field class="weights__field" kind="body" describedBy="body-weight-hint">
                <span class="weights__name">Body weight</span>
            </app-weight-field>
            <p class="weights__hint" id="body-weight-hint">{{ bodyHint() }}</p>
        </app-you-page>
    `,
    styles: `
        .weights__field {
            margin-top: 1.25rem;
        }

        .weights__name {
            color: var(--text);
        }

        .weights__hint {
            margin: 0.5rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }
    `,
})
export class WeightsComponent {
    protected readonly settings = inject(SettingsStore);
    private readonly consent = inject(ConsentService);

    protected readonly units: { value: WeightUnit; label: string }[] = [
        { value: 'kg', label: 'Kilograms (kg)' },
        { value: 'lb', label: 'Pounds (lb)' },
    ];
    protected readonly bodyHint = computed(() => bodyWeightHint(!!this.consent.weightGiven()));
}
