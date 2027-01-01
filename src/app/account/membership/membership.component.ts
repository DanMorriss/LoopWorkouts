import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, resource } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { isNativeApp } from '../../shared/native/native-app';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { AccountService } from '../account.service';
import { AppStoreService } from '../app-store.service';
import type { PaidMembership } from '../membership';
import { MembershipService } from '../membership.service';
import { returnAfterSignIn } from '../sign-in-return';
import { SignInComponent } from '../sign-in/sign-in.component';
import { WaitingComponent } from './waiting/waiting.component';
import { YouPageComponent } from '../you-page/you-page.component';
import { AppStoreJoinComponent } from './app-store-join/app-store-join.component';
import { AppleMembershipComponent } from './apple-membership/apple-membership.component';
import { BillingService } from './billing.service';
import { JoinComponent } from './join/join.component';
import { PaidMembershipComponent } from './paid-membership/paid-membership.component';
import { RedeemCodeComponent } from './redeem-code/redeem-code.component';
import { RememberedMembershipComponent } from './remembered-membership/remembered-membership.component';

/** The page's address, which /redeem, sent with a code, goes on to. */
export const MEMBERSHIP_PATH = '/account/membership';

/**
 * You → Membership (MEM-1 to MEM-4): how long the account has one for, joining and cancelling,
 * and a box for a code that gives one free, signing in first. The iPhone app has Apple's way to
 * join instead (MEM-6), signed in or not, and says nothing of the website's or of codes: Apple
 * doesn't let an app unlock things with codes of its own, or send people elsewhere to pay
 * (guideline 3.1.1). The apps find a membership from the website on the account.
 */
@Component({
    selector: 'app-membership',
    imports: [
        AppleMembershipComponent,
        AppStoreJoinComponent,
        DatePipe,
        JoinComponent,
        NgTemplateOutlet,
        PaidMembershipComponent,
        RedeemCodeComponent,
        RememberedMembershipComponent,
        SignInComponent,
        WaitingComponent,
        YouPageComponent,
    ],
    template: `
        <app-you-page heading="Membership">
            <div class="membership__now" id="membership-now" tabindex="-1">
                @switch (account.state().status) {
                    @case ('loading') {
                        <p class="membership__hint">Checking whether you're signed in…</p>
                    }
                    @case ('signed-in') {
                        @if (joining.isLoading()) {
                            <app-waiting text="Setting up your membership…" />
                        } @else if (paid(); as paid) {
                            @if (paid.by === 'apple') {
                                <app-apple-membership [paid]="paid" />
                            } @else {
                                <app-paid-membership [paid]="paid" />
                            }
                            @if (alsoApple(); as apple) {
                                <section
                                    class="membership__part"
                                    aria-labelledby="membership-apple-heading"
                                >
                                    <h3 class="membership__heading" id="membership-apple-heading">
                                        You're paying Apple too
                                    </h3>
                                    <p class="membership__hint">
                                        You only need one membership, so cancel one of them.
                                    </p>
                                    <app-apple-membership
                                        [paid]="apple"
                                        statusId="membership-apple-status"
                                    />
                                </section>
                            }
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
                                        <h3
                                            class="membership__heading"
                                            id="membership-join-heading"
                                        >
                                            Join Loop Workouts
                                        </h3>
                                        <app-join
                                            [offer]="open"
                                            (member)="focus('membership-status')"
                                        />
                                    </section>
                                }
                            }
                            @if (appStore.sells) {
                                @if (membership.current() === null) {
                                    <ng-container [ngTemplateOutlet]="appStoreJoin" />
                                } @else if (membership.checking()) {
                                    <app-waiting text="Checking your membership…" />
                                } @else {
                                    <p class="membership__hint" role="status">
                                        Your membership couldn't be checked yet. If this doesn't
                                        change, check your connection and open this page again.
                                    </p>
                                }
                            } @else if (!onWebsite) {
                                <p class="membership__hint">
                                    There's no membership on this account.
                                </p>
                            }
                        }
                        @if (takesCode()) {
                            <section
                                class="membership__part"
                                aria-labelledby="membership-code-heading"
                            >
                                <h3 class="membership__heading" id="membership-code-heading">
                                    Use a code
                                </h3>
                                <app-redeem-code (redeemed)="focus('membership-status')" />
                            </section>
                        }
                    }
                    @case ('signed-out') {
                        @if (remembered(); as current) {
                            <app-remembered-membership [membership]="current" />
                        } @else if (appStore.sells) {
                            @if (paid(); as paid) {
                                <app-apple-membership [paid]="paid" />
                            } @else {
                                <ng-container [ngTemplateOutlet]="appStoreJoin" />
                            }
                            <section class="membership__part" aria-labelledby="membership-sign-in">
                                <h3 class="membership__heading" id="membership-sign-in">
                                    {{ paid() ? 'Have it everywhere' : 'Already a member?' }}
                                </h3>
                                <app-sign-in
                                    [intro]="
                                        paid()
                                            ? 'It works on this iPhone now. Sign in to keep it with your account and have it on your other devices.'
                                            : 'Sign in, and your membership comes with your account.'
                                    "
                                    (signedIn)="focus('membership-now')"
                                />
                            </section>
                        } @else {
                            <app-sign-in
                                [intro]="signInIntro"
                                (signedIn)="focus('membership-code')"
                            />
                        }
                    }
                }
            </div>
            <ng-template #appStoreJoin>
                <section aria-labelledby="membership-join-heading">
                    <app-app-store-join (member)="focus('membership-status')" />
                </section>
            </ng-template>
        </app-you-page>
    `,
    styles: `
        @use 'type' as *;

        .membership__status {
            margin: 0;
            color: var(--text-strong);
        }

        // Focus goes to these to have them read out; there's nothing to press
        .membership__status:focus,
        .membership__now:focus {
            outline: none;
        }

        // A long address breaks rather than widening the page
        .membership__hint {
            margin: 0.5rem 0 0;
            overflow-wrap: anywhere;
            font-size: 0.85rem;
            color: var(--text-muted);
        }

        .membership__part:not(:first-child) {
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
    protected readonly appStore = inject(AppStoreService);
    protected readonly onWebsite = !isNativeApp();
    protected readonly signInIntro = this.onWebsite
        ? "Been sent a code for a free membership? Sign in first, so it's kept with your account."
        : 'Sign in, and your membership comes with your account.';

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

    /** This iPhone's from Apple, when they're paying on the website as well. */
    protected readonly alsoApple = computed((): PaidMembership | null => {
        const apple = this.appStore.membership();
        return apple?.renews && this.paid()?.by === 'web' ? { ...apple, by: 'apple' } : null;
    });

    /**
     * The account's, signed out only as the sign-in can't be renewed offline: signing out
     * forgets it. Nothing's sold to them, and the sign-in is likely to work again by itself.
     */
    protected readonly remembered = computed(() =>
        this.appStore.membership() ? null : this.membership.current()
    );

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
        void this.appStore.open();
        // Google and Apple take the page away, so they're told to come back to it; anywhere
        // else gone to in the app, signing in later goes to Today as usual
        effect(() =>
            returnAfterSignIn(this.account.state().status === 'signed-out' ? MEMBERSHIP_PATH : null)
        );
        inject(DestroyRef).onDestroy(() => returnAfterSignIn(null));
    }
}
