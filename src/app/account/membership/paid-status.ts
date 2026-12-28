import type { PaidMembership } from '../membership.service';
import { longDay } from './plan-terms';

/** What Membership says of one that's paid for (MEM-4), and what to do if a payment failed. */
export function paidStatus({ until, renews, status }: PaidMembership, checkCard: string): string {
    const ends = longDay(new Date(until));
    if (!renews) {
        return `Your membership is cancelled. You have it until ${ends}, and won't be charged again.`;
    }
    switch (status) {
        case 'past_due':
            return `Your last payment didn't go through. ${checkCard}, and it'll be tried again.`;
        case 'trialing':
            return `Your free trial ends on ${ends}, when you'll be charged for the first time.`;
        default:
            return `Your membership renews on ${ends}.`;
    }
}
