import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import type { Membership } from '../../membership';

/**
 * Membership's page for an account whose sign-in can't be checked, offline: what this device
 * remembers of its membership, with nothing to change until it's back.
 */
@Component({
    selector: 'app-remembered-membership',
    imports: [DatePipe],
    template: `
        <p class="remembered__status" id="membership-status" tabindex="-1">
            @if (membership().until; as until) {
                You have a membership, last known to run until {{ until | date: 'd MMMM y' }}.
            } @else {
                Your membership is free for good.
            }
        </p>
        <p class="remembered__hint">
            Your account can't be reached. Check your connection, then close the app and open it
            again to see or change your membership.
        </p>
    `,
    styles: `
        .remembered__status {
            margin: 0;
            color: var(--text-strong);
        }

        .remembered__hint {
            margin: 0.5rem 0 0;
            font-size: 0.85rem;
            color: var(--text-muted);
        }
    `,
})
export class RememberedMembershipComponent {
    readonly membership = input.required<Membership>();
}
