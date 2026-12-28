import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject } from '@angular/core';
import { isNativeApp } from '../../shared/native/native-app';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { AccountService } from '../account.service';
import { MembershipService } from '../membership.service';
import { returnAfterSignIn } from '../sign-in-return';
import { SignInComponent } from '../sign-in/sign-in.component';
import { YouPageComponent } from '../you-page/you-page.component';
import { RedeemCodeComponent } from './redeem-code/redeem-code.component';

/** The page's address, which /redeem, sent with a code, goes on to. */
export const MEMBERSHIP_PATH = '/account/membership';

/**
 * You → Membership (MEM-1, MEM-2): how long the account's free for, and a box for a code that
 * makes it so, signing in first. Not the box in the iPhone and Android apps: Apple doesn't let
 * an app unlock things with codes of its own (guideline 3.1.1), so a code's used on the
 * website, and the apps find its membership on the account.
 */
@Component({
    selector: 'app-membership',
    imports: [DatePipe, RedeemCodeComponent, SignInComponent, YouPageComponent],
    template: `
        <app-you-page heading="Membership">
            @switch (account.state().status) {
                @case ('loading') {
                    <p class="membership__hint">Checking whether you're signed in…</p>
                }
                @case ('signed-in') {
                    @if (membership.current(); as current) {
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
                    } @else if (!takesCodes) {
                        <p class="membership__hint">There's no membership on this account.</p>
                    }
                    @if (takesCodes && membership.current()?.until !== null) {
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
    protected readonly takesCodes = !isNativeApp();

    constructor() {
        // Google and Apple take the page away, so they're told to come back to it; anywhere
        // else gone to in the app, signing in later goes to Today as usual
        effect(() =>
            returnAfterSignIn(this.account.state().status === 'signed-out' ? MEMBERSHIP_PATH : null)
        );
        inject(DestroyRef).onDestroy(() => returnAfterSignIn(null));
    }
}
