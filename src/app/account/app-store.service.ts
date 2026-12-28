import { inject, Service, signal } from '@angular/core';
import { APP_STORE, AppleMembership, BuyResult, StorePlan } from '../shared/native/app-store';

/** Kept on this device once the App Store's been asked about: see `follow()`. */
const USED_KEY = 'app-store-used';

/**
 * Paying in the iPhone app (MEM-6): the membership this iPhone has from Apple, with an account
 * or without, and buying and restoring one. It does nothing anywhere else (`sells`).
 */
@Service()
export class AppStoreService {
    private readonly store = inject(APP_STORE);
    /** Whether a membership is sold here: only in the iPhone app. */
    readonly sells = this.store !== null;

    private readonly _membership = signal<AppleMembership | null>(null);
    /** The membership from Apple; null with none, or until it's been looked up. */
    readonly membership = this._membership.asReadonly();

    private account: string | null | undefined;
    private listening = false;
    /** One thing at a time, so signing out can't overtake signing in. */
    private last: Promise<unknown> = Promise.resolve();

    /**
     * Signed in to an account (its id), signed out (null), or it can't be told, offline
     * (undefined). RevenueCat's only asked on an iPhone that's opened Membership, so it isn't
     * told of everyone who uses the app.
     */
    async follow(account: string | null | undefined): Promise<void> {
        this.account = account;
        if (this.store && localStorage.getItem(USED_KEY) !== null) {
            await this.look();
        }
    }

    /** Opened Membership: looks up what this iPhone has, from now on whenever the app opens. */
    async open(): Promise<void> {
        if (this.store) {
            localStorage.setItem(USED_KEY, '1');
            await this.look();
        }
    }

    /**
     * What there is to buy, once it's known whether they have a membership already; rejects if
     * the App Store couldn't be reached.
     */
    async plans(): Promise<StorePlan[]> {
        await this.last;
        return this.store?.plans() ?? [];
    }

    async buy(plan: StorePlan['plan']): Promise<BuyResult> {
        // For whoever's signed in by now
        await this.last;
        const result = (await this.store?.buy(plan)) ?? 'failed';
        if (result === 'bought') {
            await this.look();
        }
        return result;
    }

    /** Finds what was bought before, giving whether there was any, or 'failed'. */
    async restore(): Promise<boolean | 'failed'> {
        try {
            const found = (await this.store?.restore()) ?? null;
            this._membership.set(found);
            return found !== null;
        } catch {
            return 'failed';
        }
    }

    private look(): Promise<void> {
        const { store } = this;
        const next = this.last.then(async () => {
            if (!store) {
                return;
            }
            if (!this.listening) {
                this.listening = true;
                store.onChange((membership) => this._membership.set(membership));
            }
            try {
                this._membership.set(await store.follow(this.account));
            } catch {
                // Offline, say: as it was
            }
        });
        this.last = next;
        return next;
    }
}
