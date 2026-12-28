import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { ChoiceFieldComponent } from '../../choice-field/choice-field.component';
import { LegalLinkDirective } from '../../../shared/navigation/legal-link.directive';
import { BillingService, Offer, PlanName } from '../billing.service';
import { LEAVE_FOR } from '../leave-for';
import { planTerms } from '../plan-terms';

const PLAN_NAMES: Record<PlanName, string> = { monthly: 'Monthly', yearly: 'Yearly' };

/**
 * Joining (MEM-3): pick a plan, read what it means, and go to Stripe's page to pay. What the
 * law has us say is all here, just before the button, as Stripe's page has no room for it.
 */
@Component({
    selector: 'app-join',
    imports: [ChoiceFieldComponent, LegalLinkDirective],
    template: `
        <app-choice-field legend="Plan" name="plan" [options]="options()" [(value)]="plan" />
        <p class="join__price">
            {{ terms().price }}
            @if (offer().trialDays; as days) {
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
            (click)="join()"
        >
            {{ terms().button }}
        </button>
        @if (failed()) {
            <p class="join__error" role="alert">
                The payment page couldn't be opened. Check your connection and try again.
            </p>
        }
        <p class="join__small">
            You pay on a page run by Stripe, which sells the membership for us and appears as
            Onelink. By joining you agree to the
            <a appLegalLink="terms" legalFrom="membership">Terms of use</a>.
        </p>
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
export class JoinComponent {
    readonly offer = input.required<Offer>();
    /** They'd joined already, elsewhere: the page has it now. */
    readonly member = output<void>();

    private readonly billing = inject(BillingService);
    private readonly leaveFor = inject(LEAVE_FOR);

    /** Waiting on the server, or leaving, so it isn't sent twice. */
    protected readonly busy = signal(false);
    protected readonly failed = signal(false);

    protected readonly options = computed(() =>
        this.offer().plans.map(({ plan }) => ({ value: plan, label: PLAN_NAMES[plan] }))
    );
    protected readonly plan = linkedSignal<PlanName>(() => this.offer().plans[0].plan);
    protected readonly terms = computed(() => {
        const { plans, trialDays } = this.offer();
        const plan = plans.find((each) => each.plan === this.plan()) ?? plans[0];
        return planTerms(plan, trialDays, new Date());
    });

    protected async join() {
        if (this.busy()) {
            return;
        }
        this.busy.set(true);
        this.failed.set(false);
        const answer = await this.billing.join(this.plan());
        if (typeof answer === 'object') {
            this.leaveFor(answer.url);
            return;
        }
        this.busy.set(false);
        if (answer === 'member') {
            this.member.emit();
        } else {
            this.failed.set(true);
        }
    }
}
