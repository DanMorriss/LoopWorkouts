import { Component, computed, inject, linkedSignal, output, resource, signal } from '@angular/core';
import { LegalLinkDirective } from '../../../shared/navigation/legal-link.directive';
import { AccountService } from '../../account.service';
import { AppStoreService } from '../../app-store.service';
import type { PlanName } from '../billing.service';
import { JoinFormComponent } from '../join-form/join-form.component';
import { WaitingComponent } from '../waiting/waiting.component';
import { appStoreTerms } from '../plan-terms';

const PROBLEMS = {
    failed: "The App Store couldn't finish that. Check your connection and try again. If you've been charged, press Restore purchases.",
    none: "There's no membership on this Apple Account to restore.",
    unrestored: "Your purchases couldn't be restored. Check your connection and try again.",
};

/**
 * Joining in the iPhone app (MEM-6), signed in or not: pick a plan, read what it means, and pay
 * in Apple's own sheet, or restore one bought before, which Apple has every app offer. An Apple
 * Account with a membership already is only offered restoring it: paying again would change its
 * plan, or do nothing.
 */
@Component({
    selector: 'app-app-store-join',
    imports: [JoinFormComponent, LegalLinkDirective, WaitingComponent],
    template: `
        <h3 class="store-join__heading" id="membership-join-heading">
            {{ hasElsewhere() ? 'You already have a membership' : 'Join Loop Workouts' }}
        </h3>
        @if (hasElsewhere()) {
            <p class="store-join__hint">
                @if (account.email(); as email) {
                    This iPhone's Apple Account has one, but it isn't kept with {{ email }}.
                    Restoring it moves it to this account, from any other it's kept with.
                } @else {
                    This iPhone's Apple Account has one. If you kept it with a Loop Workouts
                    account, sign in to that account. If not, restore it here.
                }
            </p>
            @if (problem()) {
                <p class="store-join__hint" role="alert">{{ problem() }}</p>
            }
        } @else if (plans().length) {
            <app-join-form
                [plans]="plans()"
                [(plan)]="plan"
                [busy]="busy()"
                [waiting]="doing() === 'joining' ? 'Confirming with Apple…' : ''"
                [problem]="problem()"
                (join)="join()"
            >
                You pay with your Apple Account. By joining you agree to the
                <a appLegalLink="terms" legalFrom="membership">Terms of use</a>. The
                <a appLegalLink="privacy" legalFrom="membership">Privacy notice</a> says what's kept
                about you.
            </app-join-form>
        } @else if (offer.isLoading()) {
            <app-waiting text="Asking the App Store for prices…" />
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
            class="store-join__button"
            [class]="hasElsewhere() ? 'btn-main' : 'btn-pill'"
            [attr.aria-disabled]="busy() || null"
            (click)="restore()"
        >
            Restore purchases
        </button>
        <app-waiting
            class="store-join__waiting"
            [text]="doing() === 'restoring' ? 'Looking for your purchases…' : ''"
        />
    `,
    styles: `
        @use 'interaction' as *;
        @use 'type' as *;

        :host {
            display: block;
        }

        a {
            @include text-link;
        }

        .store-join__heading {
            @include section-title;
            margin: 0 0 0.75rem;
        }

        .store-join__hint {
            margin: 0.75rem 0 0;
            font-size: 0.85rem;
            overflow-wrap: anywhere;
            color: var(--text-muted);

            // Kept there to be read out when it says something
            &:empty {
                margin: 0;
            }
        }

        .store-join__button,
        .store-join__waiting:not(:empty) {
            margin-top: 0.75rem;
        }
    `,
})
export class AppStoreJoinComponent {
    /** They have a membership now, bought or restored. */
    readonly member = output<void>();

    private readonly appStore = inject(AppStoreService);
    protected readonly account = inject(AccountService);

    /** What it's waiting on Apple for, so nothing's asked twice. */
    protected readonly doing = signal<'joining' | 'restoring' | null>(null);
    protected readonly busy = computed(() => this.doing() !== null);
    protected readonly problem = signal('');
    protected readonly message = signal('');

    protected readonly offer = resource({
        loader: async () =>
            (await this.appStore.hasElsewhere())
                ? { hasElsewhere: true, plans: [] }
                : { hasElsewhere: false, plans: await this.appStore.plans() },
    });
    /** Apple says they've a membership, which isn't here. */
    protected readonly hasElsewhere = computed(
        () => this.offer.hasValue() && this.offer.value().hasElsewhere
    );
    protected readonly plans = computed(() => {
        const now = new Date();
        return (this.offer.hasValue() ? this.offer.value().plans : []).map((each) => ({
            plan: each.plan,
            terms: appStoreTerms(each, now),
            trialDays: each.trialDays,
        }));
    });
    protected readonly plan = linkedSignal<PlanName>(() => this.plans()[0]?.plan ?? 'monthly');

    protected join() {
        return this.run('joining', async () => {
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
        return this.run('restoring', async () => {
            const found = await this.appStore.restore();
            // Apple says there is one, so finding none is something going wrong
            const failed = found === 'failed' || this.hasElsewhere();
            this.problem.set(found === true ? '' : failed ? PROBLEMS.unrestored : PROBLEMS.none);
            return found === true;
        });
    }

    /** Does `action`, once at a time, which gives whether they're a member now. */
    private async run(doing: 'joining' | 'restoring', action: () => Promise<boolean>) {
        if (this.busy()) {
            return;
        }
        this.doing.set(doing);
        this.problem.set('');
        this.message.set('');
        const member = await action();
        this.doing.set(null);
        if (member) {
            this.member.emit();
        }
    }
}
