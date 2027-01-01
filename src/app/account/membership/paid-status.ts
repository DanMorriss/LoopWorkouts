import type { PaidMembership } from '../membership';
import { longDay } from './plan-terms';

/** What Membership says of one that's paid for (MEM-4), and what to do if a payment failed. */
export function paidStatus({ until, renews, status }: PaidMembership, checkCard: string): string {
    const ends = longDay(new Date(until));
    if (!renews) {
        return `Your membership is cancelled. You have it until ${ends}, and won't be charged again.`;
    }
    if (status === 'past_due') {
        return `Your last payment didn't go through. ${checkCard}, and it'll be tried again.`;
    }
    if (until < Date.now()) {
        // Remembered from before then, as the server can't be asked
        return `Your membership was due to be paid for on ${ends}. Connect to the internet to check that it was.`;
    }
    switch (status) {
        case 'trialing':
            return `Your free trial ends on ${ends}, when you'll be charged for the first time.`;
        default:
            return `Your membership renews on ${ends}.`;
    }
}
