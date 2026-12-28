import { inject, Service } from '@angular/core';
import { ACCOUNT_CLIENT } from '../account-client';
import { MembershipService } from '../membership.service';

export type PlanName = 'monthly' | 'yearly';

/** A way to pay, with the price as Stripe has it. */
export interface Plan {
    plan: PlanName;
    /** In the currency's smallest unit: pence. */
    amount: number;
    /** As Stripe writes it, e.g. "gbp". */
    currency: string;
}

/** What this account can join on, or null if it can't yet. */
export interface Offer {
    plans: Plan[];
    /** How many days are free first: none for someone who's had a membership before. */
    trialDays: number;
}

/**
 * Paying for a membership on the website (MEM-3, MEM-4). Stripe takes the money, on pages of
 * its own; this asks `supabase/functions/billing`, which holds the key to it. Each gives false,
 * or 'failed', if it couldn't be reached.
 */
@Service()
export class BillingService {
    private readonly makeClient = inject(ACCOUNT_CLIENT);
    private readonly membership = inject(MembershipService);

    async offer(): Promise<Offer | null | 'failed'> {
        const answer = await this.ask('offer');
        if (answer === null) {
            return 'failed';
        }
        return answer['status'] === 'open' ? (answer as unknown as Offer) : null;
    }

    /** Gives the address of Stripe's page to pay on, or why there's none. */
    async join(plan: PlanName): Promise<{ url: string } | 'member' | 'failed'> {
        const answer = await this.ask('join', { plan });
        if (answer?.['status'] === 'member') {
            await this.lookUp();
            return 'member';
        }
        return toUrl(answer);
    }

    /** Gives the address of Stripe's page for the card and receipts. */
    async manage(): Promise<{ url: string } | 'failed'> {
        return toUrl(await this.ask('manage'));
    }

    /** Has the server ask Stripe, back from paying, rather than wait to be told. */
    async refresh(): Promise<boolean> {
        return (await this.ask('refresh')) !== null && this.lookUp();
    }

    /** Stops it renewing, or has it renew after all. */
    async renew(renew: boolean): Promise<boolean> {
        const answer = await this.ask(renew ? 'keep' : 'cancel');
        return answer?.['status'] === 'ok' && this.lookUp();
    }

    private async lookUp(): Promise<boolean> {
        await this.membership.signedIn(await this.makeClient());
        return true;
    }

    private async ask(action: string, more: object = {}): Promise<Record<string, unknown> | null> {
        try {
            const client = await this.makeClient();
            const { data, error } = await client.functions.invoke('billing', {
                body: { action, ...more },
            });
            return error || typeof data !== 'object' ? null : data;
        } catch {
            return null;
        }
    }
}

function toUrl(answer: Record<string, unknown> | null): { url: string } | 'failed' {
    const url = answer?.['url'];
    return typeof url === 'string' ? { url } : 'failed';
}
