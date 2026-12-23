import { Component, inject } from '@angular/core';
import { BodyFigure } from '../../models/exercise';
import { TrainingGoal } from '../../models/muscle-balance';
import { MAX_NAME_LENGTH } from '../../models/profile';
import { SettingsStore } from '../../shared/state/settings-store.service';
import { WeeklySetsFieldComponent } from '../../shared/components/weekly-sets-field/weekly-sets-field.component';
import { ChoiceFieldComponent } from '../choice-field/choice-field.component';
import { YouPageComponent } from '../you-page/you-page.component';

/**
 * You → Profile: your name, for Today's greeting (SET-7), your sex, for the body map's figure
 * (SET-5), and what you train for and the sets a week, for the muscle bars' aims (PRG-8).
 * They're saved with the settings, and synced with your account when you're signed in, with
 * what's under Weights and your equipment, as your profile.
 */
@Component({
    selector: 'app-profile',
    imports: [ChoiceFieldComponent, WeeklySetsFieldComponent, YouPageComponent],
    template: `
        <app-you-page heading="Profile">
            <!-- Saved as it's left, trimmed -->
            <label class="picker-field">
                <span class="profile__name">Name</span>
                <input
                    class="picker-field__input"
                    type="text"
                    autocomplete="given-name"
                    [maxLength]="maxNameLength"
                    [value]="settings.name()"
                    (change)="setName($event)"
                />
            </label>

            <!-- Which figure the body maps draw -->
            <app-choice-field
                class="profile__field"
                legend="Sex"
                name="bodyFigure"
                hint="For the muscle maps"
                [options]="sexes"
                [value]="settings.bodyFigure()"
                (valueChange)="settings.update({ bodyFigure: $event })"
            />

            <!-- Sets the sets a week each muscle bar aims at, below, to suit it -->
            <app-choice-field
                class="profile__field"
                legend="Training for"
                name="trainingGoal"
                hint="Changes the sets a week below to suit it"
                [options]="goals"
                [value]="settings.trainingGoal()"
                (valueChange)="settings.update({ trainingGoal: $event })"
            />
            <app-weekly-sets-field class="profile__field" />
        </app-you-page>
    `,
    styles: `
        .profile__name {
            color: var(--text);
        }

        .profile__field {
            margin-top: 1.25rem;
        }
    `,
})
export class ProfileComponent {
    protected readonly settings = inject(SettingsStore);
    protected readonly maxNameLength = MAX_NAME_LENGTH;

    protected readonly sexes: { value: BodyFigure; label: string }[] = [
        { value: 'male', label: 'Male' },
        { value: 'female', label: 'Female' },
    ];
    protected readonly goals: { value: TrainingGoal; label: string }[] = [
        { value: 'muscle', label: 'Muscle' },
        { value: 'fitness', label: 'Fitness' },
    ];

    protected setName(event: Event) {
        const input = event.target as HTMLInputElement;
        this.settings.update({ name: input.value });
        // As it's kept, e.g. without the spaces round it
        input.value = this.settings.name();
    }
}
