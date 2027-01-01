import { InjectionToken } from '@angular/core';
import type {
    CustomerInfo,
    PurchasesPackage,
    PurchasesPlugin,
} from '@revenuecat/purchases-capacitor';
import { nativePlatform } from './native-app';

/**
 * RevenueCat's public key for the iPhone app (it starts `appl_`), meant to be in the app. Without
 * it, nothing's sold in the app (docs/iphone-payments.md). Its secret key never goes here.
 */
const REVENUECAT_IPHONE_KEY = 'appl_dVVWgzfykeHLUbpVJgIZsInjHVa';
/** What both subscriptions give, as it's named in RevenueCat. */
const ENTITLEMENT = 'membership';

/** A membership paid for through Apple, while it runs. */
export interface AppleMembership {
    /** When it's next paid for, or ends if it doesn't renew, in ms since the epoch. */
    until: number;
    renews: boolean;
    /** `trialing`, `past_due` or `active`, as for one from the website. */
    status: string;
}

/** A way to pay in the App Store, in its own words, as prices differ by country. */
export interface StorePlan {
    plan: 'monthly' | 'yearly';
    /** e.g. "£24.99". */
    price: string;
    /** What it comes to a month, e.g. "£2.08", for one that's longer. */
    perMonth: string | null;
    /** How many days are free first: none for someone who's had the trial before. */
    trialDays: number;
}

/**
 * What came of paying: it's paid for; they closed Apple's sheet; it waits for a parent to
 * approve it, say; or it didn't work.
 */
export type BuyResult = 'bought' | 'cancelled' | 'waiting' | 'failed';

/** The App Store, through RevenueCat, which keeps track of who's paid. */
export interface AppStore {
    /**
     * Whose purchases these are from now on: an account's (its id), a guest's (null), or, not
     * knowing (undefined), whoever's they were. Gives their membership, which is remembered,
     * so it's there with no signal. What a guest paid for goes with them into the account.
     */
    follow(account: string | null | undefined): Promise<AppleMembership | null>;
    plans(): Promise<StorePlan[]>;
    /**
     * Whether this iPhone's Apple Account has a membership running, though RevenueCat may not
     * know it's theirs: signed out since, say, or on a new iPhone. It only looks.
     */
    subscribed(): Promise<boolean>;
    /** Opens Apple's sheet to pay. */
    buy(plan: StorePlan['plan']): Promise<BuyResult>;
    /** Looks for what this Apple Account has paid for before; it may have to be signed in. */
    restore(): Promise<AppleMembership | null>;
    /**
     * Opens Apple's own sheet of subscriptions over the app, to cancel or change one, until
     * it's closed. Rejects if it couldn't be opened.
     */
    manage(): Promise<void>;
    /**
     * What RevenueCat says they have now, rather than what it remembers, which can be from
     * before it renewed. Rejects if it can't be reached. Unlike `refresh()`, it moves nothing.
     */
    latest(): Promise<AppleMembership | null>;
    /** Asks Apple again, e.g. after that, for what they have now. */
    refresh(): Promise<AppleMembership | null>;
    /** Calls `then` whenever it changes: renewed, cancelled or approved, say. */
    onChange(then: (membership: AppleMembership | null) => void): void;
}

/** The parts of RevenueCat's plugin this uses. */
export type Purchases = Pick<
    PurchasesPlugin,
    | 'addCustomerInfoUpdateListener'
    | 'checkTrialOrIntroductoryPriceEligibility'
    | 'configure'
    | 'getAppUserID'
    | 'getCustomerInfo'
    | 'getOfferings'
    | 'invalidateCustomerInfoCache'
    | 'isAnonymous'
    | 'logIn'
    | 'logOut'
    | 'purchasePackage'
    | 'restorePurchases'
    | 'syncPurchases'
>;

/** The app's own plugin (ios/App/App/SubscriptionsSheet.swift), for what RevenueCat's can't do. */
interface SubscriptionsSheet {
    show(): Promise<void>;
    subscribed(): Promise<{ subscribed: boolean }>;
}

/** The App Store in the iPhone app, once it sells there; null everywhere else. */
export const APP_STORE = new InjectionToken<AppStore | null>('APP_STORE', {
    providedIn: 'root',
    factory: () =>
        nativePlatform() === 'ios' && REVENUECAT_IPHONE_KEY
            ? appStoreFrom(
                  REVENUECAT_IPHONE_KEY,
                  () =>
                      import('@revenuecat/purchases-capacitor').then(({ Purchases }) => ({
                          purchases: Purchases,
                      })),
                  () =>
                      import('@capacitor/core').then(({ registerPlugin }) => ({
                          sheet: registerPlugin<SubscriptionsSheet>('SubscriptionsSheet'),
                      }))
              )
            : null,
});

/** From the plugin's own lists (PURCHASES_ERROR_CODE, INTRO_ELIGIBILITY_STATUS). */
const CANCELLED = '1';
const PENDING = '20';
const ELIGIBLE = 2;
const DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30 };

/**
 * The App Store through RevenueCat's plugin, which `load` gives the first time it's needed, in
 * an object: Capacitor's plugins answer to any name, then() included, so a promise of the
 * plugin itself would wait for ever. `loadSheet` gives the app's own plugin the same way.
 */
export function appStoreFrom(
    apiKey: string,
    load: () => Promise<{ purchases: Purchases }>,
    loadSheet: () => Promise<{ sheet: SubscriptionsSheet }>
): AppStore {
    let ready: Promise<{ purchases: Purchases }> | undefined;
    const start = async () => {
        const loaded = await load();
        // With no id, it goes on as whoever it was, and `follow` puts that right
        await loaded.purchases.configure({ apiKey });
        return loaded;
    };
    const started = () =>
        (ready ??= start().catch((error: unknown) => {
            ready = undefined;
            throw error;
        }));

    const packages = async () => {
        const { purchases } = await started();
        const { current } = await purchases.getOfferings();
        return { monthly: current?.monthly ?? null, yearly: current?.annual ?? null };
    };

    const latest = async () => {
        const { purchases } = await started();
        await purchases.invalidateCustomerInfoCache();
        return membershipIn((await purchases.getCustomerInfo()).customerInfo);
    };

    return {
        latest,
        async follow(account) {
            const { purchases } = await started();
            const now = async () => membershipIn((await purchases.getCustomerInfo()).customerInfo);
            if (account === undefined) {
                return now();
            }
            const { isAnonymous } = await purchases.isAnonymous();
            if (account === null) {
                return isAnonymous ? now() : membershipIn((await purchases.logOut()).customerInfo);
            }
            if ((await purchases.getAppUserID()).appUserID === account) {
                return now();
            }
            const had = isAnonymous && (await now().catch(() => null));
            const has = membershipIn((await purchases.logIn({ appUserID: account })).customerInfo);
            if (!had || has) {
                return has;
            }
            // RevenueCat doesn't bring it along to an account that's been a guest's before
            await purchases.syncPurchases();
            return now();
        },
        async plans() {
            const { purchases } = await started();
            const found = Object.entries(await packages()).filter(
                (each): each is [StorePlan['plan'], PurchasesPackage] => each[1] !== null
            );
            const eligible = await purchases.checkTrialOrIntroductoryPriceEligibility({
                productIdentifiers: found.map(([, { product }]) => product.identifier),
            });
            return found.map(([plan, { product }]) => ({
                plan,
                price: product.priceString,
                perMonth: plan === 'yearly' ? product.pricePerMonthString : null,
                trialDays:
                    Number(eligible[product.identifier]?.status) === ELIGIBLE
                        ? freeDays(product.introPrice)
                        : 0,
            }));
        },
        async buy(plan) {
            try {
                const { purchases } = await started();
                const aPackage = (await packages())[plan];
                if (!aPackage) {
                    return 'failed';
                }
                const { customerInfo } = await purchases.purchasePackage({ aPackage });
                return membershipIn(customerInfo) ? 'bought' : 'waiting';
            } catch (error) {
                const { code } = (error ?? {}) as { code?: unknown };
                return code === CANCELLED ? 'cancelled' : code === PENDING ? 'waiting' : 'failed';
            }
        },
        async restore() {
            const { purchases } = await started();
            return membershipIn((await purchases.restorePurchases()).customerInfo);
        },
        async subscribed() {
            return (await (await loadSheet()).sheet.subscribed()).subscribed;
        },
        async manage() {
            await (await loadSheet()).sheet.show();
        },
        async refresh() {
            const { purchases } = await started();
            await purchases.syncPurchases();
            return latest();
        },
        onChange(then) {
            void started()
                .then(({ purchases }) =>
                    purchases.addCustomerInfoUpdateListener((info) => then(membershipIn(info)))
                )
                .catch(() => undefined);
        },
    };
}

function membershipIn({ entitlements }: CustomerInfo): AppleMembership | null {
    const found = entitlements.active[ENTITLEMENT];
    if (!found?.expirationDateMillis) {
        return null;
    }
    return {
        until: found.expirationDateMillis,
        renews: found.willRenew,
        status: found.billingIssueDetectedAtMillis
            ? 'past_due'
            : found.periodType === 'TRIAL'
              ? 'trialing'
              : 'active',
    };
}

/** How long an introductory offer is free for; none for one that's only cheaper. */
function freeDays(offer: PurchasesPackage['product']['introPrice']): number {
    return offer?.price === 0
        ? (DAYS[offer.periodUnit] ?? 0) * offer.periodNumberOfUnits * offer.cycles
        : 0;
}
