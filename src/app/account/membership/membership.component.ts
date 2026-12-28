import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, resource } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { isNativeApp } from '../../shared/native/native-app';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { AccountService } from '../account.service';
import { MembershipService } from '../membership.service';
import { returnAfterSignIn } from '../sign-in-return';
import { SignInComponent } from '../sign-in/sign-in.component';
import { YouPageComponent } from '../you-page/you-page.component';
import { BillingService } from './billing.service';
import { JoinComponent } from './join/join.component';
import { PaidMembershipComponent } from './paid-membership/paid-membership.component';
import { RedeemCodeComponent } from './redeem-code/redeem-code.component';

/** The page's address, which /redeem, sent with a code, goes on to. */
export const MEMBERSHIP_PATH = '/account/membership';

/**
 * You → Membership (MEM-1 to MEM-4): how long the account has one for, joining and cancelling,
 * and a box for a code that gives one free, signing in first. Not joining or the box in the
 * iPhone and Android apps: Apple doesn't let an app unlock things with codes of its own
 * (guideline 3.1.1), so both are done on the website, and the apps find its membership on the
 * account.
 */
@Component({
    selector: 'app-membership',
    imports: [
        DatePipe,
        JoinComponent,
        PaidMembershipComponent,
        RedeemCodeComponent,
        SignInComponent,
        YouPageComponent,
    ],
    template: `
        <app-you-page heading="Membership">
            @switch (account.state().status) {
                @case ('loading') {
                    <p class="membership__hint">Checking whether you're signed in…</p>
                }
                @case ('signed-in') {
                    @if (joining.isLoading()) {
                        <p class="membership__hint" role="status">Setting up your membership…</p>
                    } @else if (paid(); as paid) {
                        <app-paid-membership [paid]="paid" />
                        <p class="membership__hint">
                            It's kept with your account, {{ account.email() }}.
                        </p>
                    } @else if (membership.current(); as current) {
                        <p class="membership__status" id="membership-status" tabindex="-1">
                            @if (current.until === null) {
                                Your membership is free for good.
                            } @else {
                                Your membership is free until
                                {{ current.until | date: 'd MMMM y' }}.
                            }
                        </p>
                        <p class="membership__hint">
                            Loop Workouts is free for everyone while in beta. This is for after
                            that. It's kept with your account, {{ account.email() }}.
                        </p>
                    } @else {
                        @if (joining.value() === false) {
                            <p class="membership__hint" role="alert">
                                You've joined, but your membership isn't showing yet. Give it a
                                minute, then open this page again. You won't be charged twice.
                            </p>
                        } @else if (offer.value(); as open) {
                            @if (open !== 'failed') {
                                <section aria-labelledby="membership-join-heading">
                                    <h3 class="membership__heading" id="membership-join-heading">
                                        Join Loop Workouts
                                    </h3>
                                    <app-join
                                        [offer]="open"
                                        (member)="focus('membership-status')"
                                    />
                                </section>
                            }
                        }
                        @if (!onWebsite) {
                            <p class="membership__hint">There's no membership on this account.</p>
                        }
                    }
                    @if (takesCode()) {
                        <section class="membership__code" aria-labelledby="membership-code-heading">
                            <h3 class="membership__heading" id="membership-code-heading">
                                Use a code
                            </h3>
                            <app-redeem-code (redeemed)="focus('membership-status')" />
                        </section>
                    }
                }
                @case ('signed-out') {
                    <app-sign-in
                        intro="Been sent a code for a free membership? Sign in first, so it's kept with your account."
                        (signedIn)="focus('membership-code')"
                    />
                }
            }
        </app-you-page>
    `,
    styles: `
        @use 'type' as *;

        .membership__status {
            margin: 0;
            color: var(--text-strong);

            &:focus {
                outline: none;
            }
        }

        // A long address breaks rather than widening the page
        .membership__hint {
            margin: 0.5rem 0 0;
            overflow-wrap: anywhere;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .membership__code:not(:first-child) {
            margin-top: 1.5rem;
        }

        .membership__heading {
            @include section-title;
            margin: 0 0 0.75rem;
        }
    `,
})
export class MembershipComponent {
    protected readonly account = inject(AccountService);
    protected readonly membership = inject(MembershipService);
    protected readonly focus = injectFocusAfterRender();
    protected readonly onWebsite = !isNativeApp();

    private readonly billing = inject(BillingService);
    private readonly signedIn = computed(() => this.account.state().status === 'signed-in');
    /** Back from paying on Stripe's page, which adds `?joined`. */
    private readonly joined = inject(ActivatedRoute).snapshot.queryParamMap.has('joined');
    private readonly router = inject(Router);

    /** One paid for, unless it's cancelled and a code gives longer. */
    protected readonly paid = computed(() => {
        const current = this.membership.current();
        const paid = current?.paid;
        return paid && (paid.renews || paid.until === current.until) ? paid : undefined;
    });

    /** Not for someone who's paying, whose code would be used up alongside. */
    protected readonly takesCode = computed(() => {
        const current = this.membership.current();
        return this.onWebsite && current?.until !== null && !current?.paid?.renews;
    });

    /** Back from paying: whether the membership's here. */
    protected readonly joining = resource({
        params: () => (this.joined && this.signedIn() ? true : undefined),
        loader: async () => {
            await this.billing.refresh();
            // Gone from the address, so opening it again later doesn't say it's setting up
            void this.router.navigate([], { queryParams: {}, replaceUrl: true });
            const here = !!this.membership.current();
            if (here) {
                this.focus('membership-status');
            }
            return here;
        },
    });

    /** What there is to join on, asked only for an account known to have no membership. */
    protected readonly offer = resource({
        params: () =>
            this.onWebsite && this.signedIn() && this.membership.current() === null
                ? true
                : undefined,
        loader: () => this.billing.offer(),
    });

    constructor() {
        // Google and Apple take the page away, so they're told to come back to it; anywhere
        // else gone to in the app, signing in later goes to Today as usual
        effect(() =>
            returnAfterSignIn(this.account.state().status === 'signed-out' ? MEMBERSHIP_PATH : null)
        );
        inject(DestroyRef).onDestroy(() => returnAfterSignIn(null));
    }
}
