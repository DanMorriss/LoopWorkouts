import { TestBed } from '@angular/core/testing';
import { APP_STORE, appStoreFrom, Purchases } from './app-store';

const UNTIL = Date.UTC(2027, 0, 4, 12);
const ACCOUNT = '0b9e2a34-1111-4222-8333-444455556666';
const MEMBER = { until: UNTIL, renews: true, status: 'active' };

/** RevenueCat's answer for someone with a membership, or without. */
function info(entitlement: object | null) {
    const membership = {
        expirationDateMillis: UNTIL,
        willRenew: true,
        periodType: 'NORMAL',
        billingIssueDetectedAtMillis: null,
        ...entitlement,
    };
    return { customerInfo: { entitlements: { active: entitlement ? { membership } : {} } } };
}

/** RevenueCat's plugin: `has` is what each id has bought, and `id` whose this phone is now. */
function fakePurchases() {
    const state = { id: 'guest', has: {} as Record<string, object | null>, moves: false };
    const now = () => info(state.has[state.id] ?? null);
    const product = (identifier: string, priceString: string, pricePerMonthString: string) => ({
        product: {
            identifier,
            priceString,
            pricePerMonthString,
            introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1, cycles: 1 },
        },
    });
    const purchases = {
        configure: vi.fn(async () => undefined),
        getCustomerInfo: vi.fn(async () => now()),
        isAnonymous: async () => ({ isAnonymous: state.id === 'guest' }),
        getAppUserID: async () => ({ appUserID: state.id }),
        logIn: vi.fn(async ({ appUserID }: { appUserID: string }) => {
            if (state.moves && state.id === 'guest') {
                state.has[appUserID] ??= state.has['guest'];
            }
            state.id = appUserID;
            return now();
        }),
        logOut: vi.fn(async () => {
            state.id = 'guest';
            return now();
        }),
        syncPurchases: vi.fn(async () => {
            state.has[state.id] = state.has['guest'];
        }),
        getOfferings: vi.fn(async () => ({
            current: {
                monthly: product('membership_monthly', '£2.99', '£2.99'),
                annual: product('membership_yearly', '£24.99', '£2.08'),
            } as object | null,
        })),
        checkTrialOrIntroductoryPriceEligibility: vi.fn(async () => ({
            membership_monthly: { status: 2 },
            membership_yearly: { status: 1 },
        })),
        purchasePackage: vi.fn(async (_options: unknown): Promise<unknown> => info({})),
        restorePurchases: vi.fn(async () => now()),
        invalidateCustomerInfoCache: vi.fn(async () => undefined),
        addCustomerInfoUpdateListener: vi.fn(async (_then: (info: unknown) => void) => 'id'),
    };
    return { state, purchases };
}

describe('the App Store, through RevenueCat (MEM-6)', () => {
    let fake: ReturnType<typeof fakePurchases>;
    const sheet = {
        show: vi.fn(async () => undefined),
        subscribed: vi.fn(async () => ({ subscribed: true })),
    };
    const store = () =>
        appStoreFrom(
            'appl_key',
            async () => ({ purchases: fake.purchases as unknown as Purchases }),
            async () => ({ sheet })
        );

    beforeEach(() => {
        fake = fakePurchases();
    });

    it("isn't there in a browser", () => {
        expect(TestBed.inject(APP_STORE)).toBeNull();
    });

    it('says what a membership is: running, in its trial, cancelled or not paid', async () => {
        const said = (entitlement: object | null) => {
            fake.state.has['guest'] = entitlement;
            return store().follow(null);
        };
        expect(await said({})).toEqual(MEMBER);
        expect(await said({ periodType: 'TRIAL' })).toEqual({ ...MEMBER, status: 'trialing' });
        expect(await said({ willRenew: false })).toEqual({ ...MEMBER, renews: false });
        expect(await said({ billingIssueDetectedAtMillis: 1 })).toEqual({
            ...MEMBER,
            status: 'past_due',
        });
        expect(await said(null)).toBeNull();
    });

    it('starts RevenueCat once, and again only if it failed', async () => {
        const appStore = store();
        fake.purchases.configure.mockRejectedValueOnce(new Error('offline'));
        await expect(appStore.follow(null)).rejects.toThrow('offline');
        await appStore.follow(null);
        await appStore.follow(null);
        expect(fake.purchases.configure).toHaveBeenCalledTimes(2);
        expect(fake.purchases.configure).toHaveBeenCalledWith({ apiKey: 'appl_key' });
    });

    it('takes what a guest bought into the account they sign in to', async () => {
        fake.state.has['guest'] = {};
        fake.state.moves = true;
        expect(await store().follow(ACCOUNT)).toEqual(MEMBER);
        expect(fake.purchases.logIn).toHaveBeenCalledWith({ appUserID: ACCOUNT });
        expect(fake.purchases.syncPurchases).not.toHaveBeenCalled();
    });

    it("takes it itself when RevenueCat doesn't", async () => {
        fake.state.has['guest'] = {};
        expect(await store().follow(ACCOUNT)).toEqual(MEMBER);
        expect(fake.purchases.syncPurchases).toHaveBeenCalledOnce();
    });

    it("doesn't take one account's to the next", async () => {
        fake.state.id = 'another';
        fake.state.has['another'] = {};
        expect(await store().follow(ACCOUNT)).toBeNull();
        expect(fake.purchases.syncPurchases).not.toHaveBeenCalled();
    });

    it('forgets the account once signed out, but not when it only might be', async () => {
        fake.state.id = ACCOUNT;
        fake.state.has[ACCOUNT] = {};
        expect(await store().follow(undefined)).toEqual(MEMBER);
        expect(await store().follow(ACCOUNT)).toEqual(MEMBER);
        expect(fake.purchases.logIn).not.toHaveBeenCalled();
        expect(fake.purchases.logOut).not.toHaveBeenCalled();
        expect(await store().follow(null)).toBeNull();
        expect(fake.purchases.logOut).toHaveBeenCalledOnce();
        await store().follow(null);
        expect(fake.purchases.logOut).toHaveBeenCalledOnce();
    });

    it("gives Apple's prices, and the trial only to someone who can have it", async () => {
        expect(await store().plans()).toEqual([
            { plan: 'monthly', price: '£2.99', perMonth: null, trialDays: 7 },
            { plan: 'yearly', price: '£24.99', perMonth: '£2.08', trialDays: 0 },
        ]);
        fake.purchases.getOfferings.mockResolvedValue({ current: null });
        expect(await store().plans()).toEqual([]);
    });

    it('buys, and says what came of it', async () => {
        const buy = () => store().buy('yearly');
        expect(await buy()).toBe('bought');
        expect(fake.purchases.purchasePackage.mock.lastCall![0]).toMatchObject({
            aPackage: { product: { identifier: 'membership_yearly' } },
        });
        for (const [code, result] of [
            ['1', 'cancelled'],
            ['20', 'waiting'],
            ['10', 'failed'],
        ]) {
            fake.purchases.purchasePackage.mockRejectedValueOnce({ code });
            expect(await buy(), code).toBe(result);
        }
        fake.purchases.getOfferings.mockResolvedValue({ current: null });
        expect(await buy()).toBe('failed');
    });

    it("opens Apple's sheet of subscriptions, then asks afresh what they have", async () => {
        fake.state.has['guest'] = { willRenew: false };
        const appStore = store();
        await appStore.manage();
        expect(sheet.show).toHaveBeenCalledOnce();
        expect(await appStore.refresh()).toEqual({ ...MEMBER, renews: false });
        expect(fake.purchases.syncPurchases).toHaveBeenCalledOnce();
        expect(fake.purchases.invalidateCustomerInfoCache).toHaveBeenCalledOnce();
    });

    it('asks RevenueCat afresh, moving nothing, and rejects when it cannot', async () => {
        fake.state.has['guest'] = {};
        expect(await store().latest()).toEqual(MEMBER);
        expect(fake.purchases.invalidateCustomerInfoCache).toHaveBeenCalledOnce();
        expect(fake.purchases.syncPurchases).not.toHaveBeenCalled();
        fake.purchases.getCustomerInfo.mockRejectedValueOnce(new Error('offline'));
        await expect(store().latest()).rejects.toThrow('offline');
    });

    it('asks Apple whether there is a membership, without RevenueCat', async () => {
        expect(await store().subscribed()).toBe(true);
        sheet.subscribed.mockResolvedValue({ subscribed: false });
        expect(await store().subscribed()).toBe(false);
        expect(fake.purchases.configure).not.toHaveBeenCalled();
        expect(fake.purchases.syncPurchases).not.toHaveBeenCalled();
    });

    it('restores, and hears of changes', async () => {
        fake.state.has['guest'] = {};
        const appStore = store();
        expect(await appStore.restore()).toEqual(MEMBER);

        const heard = vi.fn();
        appStore.onChange(heard);
        await vi.waitFor(() =>
            expect(fake.purchases.addCustomerInfoUpdateListener).toHaveBeenCalled()
        );
        fake.purchases.addCustomerInfoUpdateListener.mock.lastCall![0](info(null).customerInfo);
        expect(heard).toHaveBeenCalledWith(null);
    });
});
