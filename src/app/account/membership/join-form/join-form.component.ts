import { Component, computed, input, model, output } from '@angular/core';
import { ChoiceFieldComponent } from '../../choice-field/choice-field.component';
import type { PlanName } from '../billing.service';
import type { PlanTerms } from '../plan-terms';

const PLAN_NAMES: Record<PlanName, string> = { monthly: 'Monthly', yearly: 'Yearly' };

/**
 * Picking a plan and reading what it means, just above the button to pay (MEM-3, MEM-6): the
 * same for the website and the App Store, whose small print goes inside.
 */
@Component({
    selector: 'app-join-form',
    imports: [ChoiceFieldComponent],
    template: `
        <app-choice-field legend="Plan" name="plan" [options]="options()" [(value)]="plan" />
        <p class="join__price">
            {{ terms().price }}
            @if (trialDays(); as days) {
                <span class="join__trial">after {{ days }} days free</span>
            }
        </p>
        <dl class="join__points">
            @for (point of terms().points; track point.name) {
                <dt class="join__name">{{ point.name }}</dt>
                <dd class="join__text">{{ point.text }}</dd>
            }
        </dl>
        <button
            type="button"
            class="btn-main join__button"
            [attr.aria-disabled]="busy() || null"
            (click)="join.emit()"
        >
            {{ terms().button }}
        </button>
        @if (problem()) {
            <p class="join__error" role="alert">{{ problem() }}</p>
        }
        <p class="join__small"><ng-content /></p>
    `,
    styles: `
        @use 'type' as *;

        :host {
            display: block;
        }

        .join__price {
            margin: 1.25rem 0 0;
            @include display;
            font-size: 1.6rem;
            color: var(--text-strong);
        }

        .join__trial {
            font-family: var(--font-text);
            font-size: 0.95rem;
            letter-spacing: normal;
            color: var(--text-muted);
        }

        .join__points {
            margin: 0.75rem 0 1.25rem;
            font-size: 0.9rem;
        }

        .join__name {
            margin-top: 0.75rem;
            color: var(--text-strong);
            font-weight: 600;
        }

        .join__text {
            margin: 0.15rem 0 0;
            overflow-wrap: anywhere;
            color: var(--text);
        }

        .join__button {
            width: 100%;
        }

        .join__error,
        .join__small {
            margin: 0.75rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .join__error {
            color: var(--text-danger);
        }
    `,
})
export class JoinFormComponent {
    readonly plans = input.required<readonly PlanName[]>();
    readonly plan = model.required<PlanName>();
    readonly terms = input.required<PlanTerms>();
    readonly trialDays = input.required<number>();
    /** Waiting, so it isn't sent twice. */
    readonly busy = input(false);
    /** Why it didn't work, or empty. */
    readonly problem = input('');
    readonly join = output<void>();

    protected readonly options = computed(() =>
        this.plans().map((plan) => ({ value: plan, label: PLAN_NAMES[plan] }))
    );
}
