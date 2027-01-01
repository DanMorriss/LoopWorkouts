import { inject, Service, signal } from '@angular/core';
import { APP_STORE, AppleMembership, BuyResult, StorePlan } from '../shared/native/app-store';

/** Kept on this device once the App Store's been asked about: see `follow()`. */
const USED_KEY = 'app-store-used';
/** The account and membership the server was last told of: see `tell()`. */
const TOLD_KEY = 'app-store-told';

/**
 * What came of looking for a membership to start a workout with: this iPhone's Apple Account has
 * one that isn't theirs here; there's none but what `membership` has; or it couldn't be told.
 */
export type AppStoreCheck = 'elsewhere' | 'none' | 'unchecked';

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
    private readonly _checking = signal(false);
    /** Finding out what was done on Apple's sheet of subscriptions, now it's closed. */
    readonly checking = this._checking.asReadonly();

    private account: string | null | undefined;
    private listening = false;
    /**
     * Buying or restoring, when RevenueCat says what's changed before it's finished: that waits
     * for the answer, so the page isn't changed under what's asking.
     */
    private asking = false;
    private heard = false;
    /** Has our server look up what the signed-in account has from Apple. */
    private tellServer?: () => Promise<boolean>;
    /** One thing at a time, so signing out can't overtake signing in. */
    private last: Promise<unknown> = Promise.resolve();

    /**
     * Signed in to an account (its id), signed out (null), or it can't be told, offline
     * (undefined). RevenueCat's only asked on an iPhone that's opened Membership, or, with the
     * lock on, looked for one to start a workout (`check()`), so it isn't told of everyone who
     * uses the app. With an account, `tellServer` has our server look up what it has.
     */
    async follow(
        account: string | null | undefined,
        tellServer?: () => Promise<boolean>
    ): Promise<void> {
        this.account = account;
        this.tellServer = tellServer;
        if (this.store && localStorage.getItem(USED_KEY) !== null) {
            await this.look();
        }
    }

    /** Once whatever's being looked up has been. */
    async settled(): Promise<void> {
        await this.last;
    }

    /**
     * Opened Membership: looks up what this iPhone has, from now on whenever the app opens.
     * Gives whether it could. `afresh` doesn't take RevenueCat's memory of there being none.
     */
    async open(afresh = false): Promise<boolean> {
        if (!this.store) {
            return false;
        }
        localStorage.setItem(USED_KEY, '1');
        return this.look(afresh);
    }

    /**
     * Before someone's told they need a membership to start a workout (MEM-7): looks up what
     * this iPhone has, which may be a new one that's never opened Membership, then asks Apple
     * itself, as RevenueCat goes by its own ids. It only looks: restoring is left to them.
     */
    async check(): Promise<AppStoreCheck> {
        if (!this.sells) {
            return 'none';
        }
        try {
            if (!(await this.open(true))) {
                return 'unchecked';
            }
            return (await this.isElsewhere()) ? 'elsewhere' : 'none';
        } catch {
            return 'unchecked';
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

    /**
     * Whether this iPhone's Apple Account has a membership that isn't this account's, or this
     * guest's, as far as RevenueCat knows. False if Apple couldn't be asked.
     */
    async hasElsewhere(): Promise<boolean> {
        try {
            return await this.isElsewhere();
        } catch {
            return false;
        }
    }

    /** As `hasElsewhere()`, but rejects if Apple couldn't be asked. */
    private async isElsewhere(): Promise<boolean> {
        await this.last;
        return !this.membership() && !!(await this.store?.subscribed());
    }

    async buy(plan: StorePlan['plan']): Promise<BuyResult> {
        // For whoever's signed in by now
        await this.last;
        this.asking = true;
        const result = (await this.store?.buy(plan)) ?? 'failed';
        this.asking = false;
        if (result === 'bought' || this.heard) {
            this.heard = false;
            await this.look();
        }
        return result;
    }

    /** Finds what was bought before, giving whether there was any, or 'failed'. */
    async restore(): Promise<boolean | 'failed'> {
        this.asking = true;
        try {
            const found = (await this.store?.restore()) ?? null;
            this._membership.set(found);
            // It may have come back from another account, so it's told whatever it knew
            localStorage.removeItem(TOLD_KEY);
            void this.tell();
            return found !== null;
        } catch {
            return 'failed';
        } finally {
            this.asking = this.heard = false;
        }
    }

    /**
     * Opens Apple's sheet to cancel or change it, then finds out what was done. False if the
     * sheet couldn't be opened.
     */
    async manage(): Promise<boolean> {
        try {
            await this.store!.manage();
        } catch {
            return false;
        }
        this._checking.set(true);
        try {
            this._membership.set(await this.store!.refresh());
        } catch {
            // Offline, say: RevenueCat says once it hears
        }
        this._checking.set(false);
        return true;
    }

    /**
     * Has our server look up a membership this account has, once for each time it's paid for:
     * RevenueCat doesn't tell it of one bought as a guest and brought in by signing in. If the
     * server can't be reached, it's told next time the app opens.
     */
    private async tell(): Promise<void> {
        const membership = this._membership();
        if (!this.account || !membership) {
            return;
        }
        const telling = `${this.account} ${membership.until}`;
        if (localStorage.getItem(TOLD_KEY) !== telling && (await this.tellServer?.())) {
            localStorage.setItem(TOLD_KEY, telling);
        }
    }

    /** Looks up what whoever's here has, giving whether it could. */
    private look(afresh = false): Promise<boolean> {
        const { store } = this;
        const next = this.last.then(async () => {
            if (!store) {
                return false;
            }
            if (!this.listening) {
                this.listening = true;
                store.onChange((membership) => {
                    if (this.asking) {
                        this.heard = true;
                    } else {
                        this._membership.set(membership);
                    }
                });
            }
            try {
                const { account } = this;
                const found = await store.follow(account);
                this._membership.set(found ?? (afresh ? await store.latest() : null));
                if (account === null) {
                    // It may go to someone else, then come back
                    localStorage.removeItem(TOLD_KEY);
                }
                void this.tell();
                return true;
            } catch {
                // Offline, say: as it was
                return false;
            }
        });
        this.last = next;
        return next;
    }
}
