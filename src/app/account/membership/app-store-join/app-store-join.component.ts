import { Component, computed, inject, linkedSignal, output, resource, signal } from '@angular/core';
import { LegalLinkDirective } from '../../../shared/navigation/legal-link.directive';
import { AppStoreService } from '../../app-store.service';
import type { PlanName } from '../billing.service';
import { JoinFormComponent } from '../join-form/join-form.component';
import { appStoreTerms } from '../plan-terms';

const PROBLEMS = {
    failed: "The App Store couldn't finish that. Check your connection and try again. If you've been charged, press Restore purchases.",
    none: "There's no membership on this Apple Account to restore.",
    unrestored: "Your purchases couldn't be restored. Check your connection and try again.",
};

/**
 * Joining in the iPhone app (MEM-6), signed in or not: pick a plan, read what it means, and pay
 * in Apple's own sheet, or restore one bought before, which Apple has every app offer.
 */
@Component({
    selector: 'app-app-store-join',
    imports: [JoinFormComponent, LegalLinkDirective],
    template: `
        @if (chosen(); as chosen) {
            <app-join-form
                [plans]="names()"
                [(plan)]="plan"
                [terms]="chosen.terms"
                [trialDays]="chosen.trialDays"
                [busy]="busy()"
                [problem]="problem()"
                (join)="join()"
            >
                You pay with your Apple Account. By joining you agree to the
                <a appLegalLink="terms" legalFrom="membership">Terms of use</a>. The
                <a appLegalLink="privacy" legalFrom="membership">Privacy notice</a> says what's kept
                about you.
            </app-join-form>
        } @else if (offer.isLoading()) {
            <p class="store-join__hint" role="status">Asking the App Store for prices…</p>
        } @else {
            <p class="store-join__hint" role="alert">
                The App Store couldn't be reached. Check your connection and try again.
            </p>
            <button type="button" class="btn-pill store-join__button" (click)="offer.reload()">
                Try again
            </button>
            @if (problem()) {
                <p class="store-join__hint" role="alert">{{ problem() }}</p>
            }
        }
        <p class="store-join__hint" role="status">{{ message() }}</p>
        <button
            type="button"
            class="btn-pill store-join__button"
            [attr.aria-disabled]="busy() || null"
            (click)="restore()"
        >
            Restore purchases
        </button>
    `,
    styles: `
        @use 'interaction' as *;

        :host {
            display: block;
        }

        a {
            @include text-link;
        }

        .store-join__hint {
            margin: 0.75rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);

            // Kept there to be read out when it says something
            &:empty {
                margin: 0;
            }
        }

        .store-join__button {
            margin-top: 0.75rem;
        }
    `,
})
export class AppStoreJoinComponent {
    /** They have a membership now, bought or restored. */
    readonly member = output<void>();

    private readonly appStore = inject(AppStoreService);

    /** Waiting on Apple, so nothing's asked twice. */
    protected readonly busy = signal(false);
    protected readonly problem = signal('');
    protected readonly message = signal('');

    protected readonly offer = resource({ loader: () => this.appStore.plans() });
    private readonly plans = computed(() => (this.offer.hasValue() ? this.offer.value() : []));
    protected readonly names = computed(() => this.plans().map(({ plan }) => plan));
    protected readonly plan = linkedSignal<PlanName>(() => this.names()[0]);
    protected readonly chosen = computed(() => {
        const plan = this.plans().find((each) => each.plan === this.plan());
        return plan && { terms: appStoreTerms(plan, new Date()), trialDays: plan.trialDays };
    });

    protected join() {
        return this.run('', async () => {
            const result = await this.appStore.buy(this.plan());
            if (result === 'waiting') {
                this.message.set(
                    'Waiting for this to be approved. Your membership starts once it has been.'
                );
            }
            this.problem.set(result === 'failed' ? PROBLEMS.failed : '');
            return result === 'bought';
        });
    }

    protected restore() {
        return this.run('Looking for your purchases…', async () => {
            const found = await this.appStore.restore();
            this.message.set('');
            this.problem.set(found === 'failed' ? PROBLEMS.unrestored : found ? '' : PROBLEMS.none);
            return found === true;
        });
    }

    /** Does `action`, once at a time, which gives whether they're a member now. */
    private async run(message: string, action: () => Promise<boolean>) {
        if (this.busy()) {
            return;
        }
        this.busy.set(true);
        this.problem.set('');
        this.message.set(message);
        const member = await action();
        this.busy.set(false);
        if (member) {
            this.member.emit();
        }
    }
}
