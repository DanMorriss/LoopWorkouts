import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { LegalLinkDirective } from '../../../shared/navigation/legal-link.directive';
import { BillingService, Offer, PlanName } from '../billing.service';
import { JoinFormComponent } from '../join-form/join-form.component';
import { LEAVE_FOR } from '../leave-for';
import { planTerms } from '../plan-terms';

/**
 * Joining on the website (MEM-3): pick a plan, read what it means, and go to Stripe's page to
 * pay. What the law has us say is all here, just before the button, as Stripe's page has no
 * room for it.
 */
@Component({
    selector: 'app-join',
    imports: [JoinFormComponent, LegalLinkDirective],
    template: `
        <app-join-form
            [plans]="plans()"
            [(plan)]="plan"
            [busy]="busy()"
            [waiting]="busy() ? 'Opening the payment page…' : ''"
            [problem]="
                failed()
                    ? 'The payment page couldn\\'t be opened. Check your connection and try again.'
                    : ''
            "
            (join)="join()"
        >
            You pay on a page run by Stripe, which sells the membership for us and appears as
            Onelink. By joining you agree to the
            <a appLegalLink="terms" legalFrom="membership">Terms of use</a>.
        </app-join-form>
    `,
    styles: `
        @use 'interaction' as *;

        a {
            @include text-link;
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

    protected readonly plans = computed(() => {
        const { plans, trialDays } = this.offer();
        const now = new Date();
        return plans.map((each) => ({
            plan: each.plan,
            terms: planTerms(each, trialDays, now),
            trialDays,
        }));
    });
    protected readonly plan = linkedSignal<PlanName>(() => this.plans()[0].plan);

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
