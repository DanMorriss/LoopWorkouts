import { Provider } from '@angular/core';
import { APP_STORE, AppleMembership, AppStore, BuyResult, StorePlan } from '../native/app-store';

export const STORE_PLANS: StorePlan[] = [
    { plan: 'monthly', price: '£2.99', perMonth: null, trialDays: 7 },
    { plan: 'yearly', price: '£24.99', perMonth: '£2.08', trialDays: 7 },
];

/**
 * The App Store, as in the iPhone app once it sells there, with `membership` bought on this
 * iPhone, if any. `change()` is Apple saying it's changed.
 */
export function fakeAppStore(membership: AppleMembership | null = null) {
    let has = membership;
    let listener: ((membership: AppleMembership | null) => void) | undefined;
    const store = {
        follow: vi.fn<AppStore['follow']>(async () => has),
        plans: vi.fn<AppStore['plans']>(async () => STORE_PLANS),
        subscribed: vi.fn<AppStore['subscribed']>(async () => false),
        buy: vi.fn<AppStore['buy']>(async (): Promise<BuyResult> => 'cancelled'),
        restore: vi.fn<AppStore['restore']>(async () => has),
        manage: vi.fn<AppStore['manage']>(async () => undefined),
        latest: vi.fn<AppStore['latest']>(async () => has),
        refresh: vi.fn<AppStore['refresh']>(async () => has),
        onChange: (then: (membership: AppleMembership | null) => void) => {
            listener = then;
        },
        /** What's bought now, without saying so. */
        set(membership: AppleMembership | null) {
            has = membership;
        },
        change(membership: AppleMembership | null) {
            has = membership;
            listener?.(membership);
        },
    };
    return store;
}

export function provideFakeAppStore(store: ReturnType<typeof fakeAppStore>): Provider {
    return { provide: APP_STORE, useValue: store };
}
