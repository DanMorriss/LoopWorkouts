import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
    FakeAccountClient,
    fakeAccountClient,
    provideFakeAccountClient,
} from '../../shared/testing/fake-account-client';
import { fakeAppStore, provideFakeAppStore } from '../../shared/testing/fake-app-store';
import { fakeSyncStarter, provideFakeSyncStarter } from '../../shared/testing/fake-sync';
import { AccountComponent } from '../account.component';
import { AccountService } from '../account.service';
import { AppStoreService } from '../app-store.service';
import { LeavingComponent } from '../leaving/leaving.component';
import type { Membership } from '../membership';
import { MembershipComponent } from './membership.component';

const UNTIL = Date.UTC(2027, 0, 4, 12);
const APPLE = { until: UNTIL, renews: true, status: 'trialing' };
const WEB = { until: UNTIL, renews: true, status: 'active', by: 'web' as const };
const TRIAL_ENDS =
    "Your free trial ends on 4 January 2027, when you'll be charged for the first time.";

describe('paying in the iPhone app (MEM-6)', () => {
    let fixture: ComponentFixture<unknown>;
    let element: HTMLElement;
    let client: FakeAccountClient;
    let store: ReturnType<typeof fakeAppStore>;

    async function create({
        email = null as string | null,
        membership = null as Membership | null,
        page = MembershipComponent as Type<unknown>,
        offline = false,
    } = {}) {
        (globalThis as { Capacitor?: unknown }).Capacitor = {
            isNativePlatform: () => true,
            getPlatform: () => 'ios',
        };
        client = fakeAccountClient(email, { membership, offline });
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                provideFakeAccountClient(client),
                provideFakeAppStore(store),
                provideFakeSyncStarter(fakeSyncStarter()),
            ],
        });
        fixture = TestBed.createComponent(page);
        element = fixture.nativeElement;
        document.body.appendChild(element);
        await settle();
    }
    async function settle() {
        for (let i = 0; i < 8; i++) {
            await fixture.whenStable();
            await new Promise((resolve) => setTimeout(resolve));
        }
    }
    async function press(label: string) {
        const button = [...element.querySelectorAll('button')].find(
            (each) => each.textContent?.trim() === label
        );
        expect(button, label).toBeDefined();
        button!.click();
        await settle();
    }
    const text = () => element.textContent!.replace(/\s+/g, ' ');
    const status = () => element.querySelector('#membership-status')?.textContent?.trim();
    const alert = () => element.querySelector('[role="alert"]')?.textContent?.trim();

    beforeEach(() => {
        vi.setSystemTime(Date.UTC(2026, 11, 28, 12));
        store = fakeAppStore();
    });

    afterEach(() => {
        vi.useRealTimers();
        fixture.destroy();
        element.remove();
        delete (globalThis as { Capacitor?: unknown }).Capacitor;
        localStorage.clear();
        sessionStorage.clear();
    });

    it("sells at Apple's prices with no account, saying nothing of codes or the website", async () => {
        await create();
        expect(text()).toContain('£2.99 a month after 7 days free');
        expect(text()).toContain('Restore purchases');
        expect(element.querySelector('a[href^="/terms"]')).not.toBeNull();
        expect(element.querySelector('a[href^="/privacy"]')).not.toBeNull();
        expect(text()).not.toMatch(/\bcode for\b|website|Stripe|Onelink/);

        await press('Yearly');
        expect(text()).toContain("That's about £2.08 a month.");
        store.buy.mockImplementation(async () => {
            store.set(APPLE);
            return 'bought';
        });
        await press('Start free, then pay £24.99 a year');

        expect(store.buy).toHaveBeenCalledWith('yearly');
        expect(status()).toBe(TRIAL_ENDS);
        expect(document.activeElement?.id).toBe('membership-status');
        expect(element.querySelector('app-app-store-join')).toBeNull();
        expect(element.querySelector('app-sign-in')).not.toBeNull();
    });

    it('picks a plan by a swipe, and offers no free days on one Apple gives none for', async () => {
        const [monthly, yearly] = await store.plans();
        store.plans.mockResolvedValue([monthly, { ...yearly, trialDays: 0 }]);
        await create();
        const track = element.querySelector('.swipe-tabs__track')!;
        track.dispatchEvent(new Event('touchstart'));
        track.scrollTo({ left: track.clientWidth, behavior: 'instant' });

        await vi.waitFor(() =>
            expect(element.querySelector('.btn-main')?.textContent).toContain(
                'Join and pay £24.99 a year'
            )
        );
        const shown = element.querySelector('[role="tabpanel"]:not([inert])')!;
        expect(shown.textContent).toContain('£24.99 today');
        expect(shown.textContent).not.toContain('free');
    });

    it("says it's confirming until it knows, though RevenueCat says so first", async () => {
        await create();
        let answer!: () => void;
        store.buy.mockImplementation(async () => {
            store.change(APPLE);
            await new Promise<void>((resolve) => (answer = resolve));
            return 'bought';
        });
        await press('Start free, then pay £2.99 a month');
        expect(element.querySelector('app-join-form [role="status"]')?.textContent).toContain(
            'Confirming with Apple…'
        );
        expect(element.querySelector('.btn-main')?.getAttribute('aria-disabled')).toBe('true');

        answer();
        await settle();
        expect(status()).toBe(TRIAL_ENDS);
        expect(document.activeElement?.id).toBe('membership-status');
    });

    it("says nothing when Apple's sheet is closed, and what to do when it fails or waits", async () => {
        await create();
        const pay = () => press('Start free, then pay £2.99 a month');
        await pay();
        expect(alert()).toBeUndefined();

        store.buy.mockResolvedValue('failed');
        await pay();
        expect(alert()).toContain("The App Store couldn't finish that.");

        store.buy.mockResolvedValue('waiting');
        await pay();
        expect(alert()).toBeUndefined();
        expect(text()).toContain('Waiting for this to be approved.');

        store.change(APPLE);
        await settle();
        expect(status()).toBe(TRIAL_ENDS);
    });

    it('restores one bought before, or says there is none', async () => {
        await create();
        await press('Restore purchases');
        expect(alert()).toBe("There's no membership on this Apple Account to restore.");

        store.restore.mockRejectedValueOnce(new Error('offline'));
        await press('Restore purchases');
        expect(alert()).toContain("Your purchases couldn't be restored.");

        store.set({ ...APPLE, renews: false });
        await press('Restore purchases');
        expect(status()).toContain('Your membership is cancelled.');
        expect(document.activeElement?.id).toBe('membership-status');
    });

    it('offers restoring, not paying, when Apple has a membership the app does not', async () => {
        store.subscribed.mockResolvedValue(true);
        await create();
        const heading = () => element.querySelector('#membership-join-heading')?.textContent;
        expect(heading()).toContain('You already have a membership');
        expect(text()).toContain('sign in to that account. If not, restore it here.');
        expect(element.querySelector('app-join-form')).toBeNull();
        expect(text()).not.toMatch(/£|free/);
        expect(element.querySelector('app-sign-in')).not.toBeNull();
        expect(store.plans).not.toHaveBeenCalled();
        expect(store.restore).not.toHaveBeenCalled();

        // Apple says there is one, so it never says there's none
        await press('Restore purchases');
        expect(alert()).toContain("Your purchases couldn't be restored.");

        store.set(APPLE);
        await press('Restore purchases');
        expect(status()).toBe(TRIAL_ENDS);
        expect(document.activeElement?.id).toBe('membership-status');
    });

    it('says restoring moves it, to someone signed in', async () => {
        store.subscribed.mockResolvedValue(true);
        await create({ email: 'me@example.com' });
        expect(text()).toContain("it isn't kept with me@example.com. Restoring it moves it");
        expect(text()).not.toContain('sign in to that account');
    });

    it("sells as usual when Apple can't be asked", async () => {
        store.subscribed.mockRejectedValue(new Error('no plugin'));
        await create();
        expect(element.querySelector('#membership-join-heading')?.textContent).toContain(
            'Join Loop Workouts'
        );
        expect(text()).toContain('£2.99 a month after 7 days free');
    });

    it('can try again when the App Store could not be reached', async () => {
        store.plans.mockRejectedValueOnce(new Error('offline'));
        await create();
        expect(alert()).toContain("The App Store couldn't be reached.");
        await press('Try again');
        expect(text()).toContain('£2.99 a month');
    });

    it('sells to an account with no membership, but not to one with', async () => {
        await create({ email: 'me@example.com' });
        expect(store.follow).toHaveBeenLastCalledWith(expect.any(String));
        expect(element.querySelector('app-app-store-join')).not.toBeNull();
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        await create({ email: 'me@example.com', membership: { until: UNTIL, paid: WEB } });
        expect(element.querySelector('app-app-store-join')).toBeNull();
        expect(status()).toBe('Your membership renews on 4 January 2027.');
        expect(text()).not.toContain('paying Apple too');
    });

    it("sells nothing to a member whose sign-in can't be renewed offline", async () => {
        await create({ email: 'me@example.com', membership: { until: UNTIL, paid: WEB } });
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        await create({ offline: true });
        expect(status()).toBe('You have a membership, last known to run until 4 January 2027.');
        expect(text()).toContain("Your account can't be reached.");
        expect(element.querySelector('app-app-store-join')).toBeNull();
        expect(element.querySelector('app-apple-membership')).toBeNull();
        expect(element.querySelector('app-sign-in')).toBeNull();
    });

    it('says so to someone paying twice', async () => {
        store = fakeAppStore(APPLE);
        await create({ email: 'me@example.com', membership: { until: UNTIL, paid: WEB } });
        expect(status()).toBe('Your membership renews on 4 January 2027.');
        expect(text()).toContain("You're paying Apple too");
        expect(element.querySelector('#membership-apple-status')?.textContent).toContain(
            TRIAL_ENDS
        );
    });

    it('sends people to Apple to cancel, on any device', async () => {
        const paid = { ...APPLE, by: 'apple' as const };
        await create({ email: 'me@example.com', membership: { until: UNTIL, paid } });
        expect(
            element.querySelector('a[href="https://apps.apple.com/account/subscriptions"]')
        ).not.toBeNull();
        expect(text()).not.toContain('Cancel membership');
    });

    it("opens Apple's sheet to cancel on the iPhone, and says so once it has", async () => {
        store = fakeAppStore(APPLE);
        await create();
        let answer!: () => void;
        store.refresh.mockImplementation(async () => {
            await new Promise<void>((resolve) => (answer = resolve));
            return { ...APPLE, renews: false };
        });
        const link = element.querySelector<HTMLAnchorElement>('a[appManageApple]')!;
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        link.dispatchEvent(click);
        await settle();
        expect(click.defaultPrevented).toBe(true);
        expect(store.manage).toHaveBeenCalledOnce();
        expect(text()).toContain('Checking your membership…');

        answer();
        await settle();
        expect(text()).not.toContain('Checking your membership…');
        expect(status()).toContain('Your membership is cancelled.');
    });

    it("goes to Apple's page when its sheet can't be opened", async () => {
        const opened = vi.spyOn(window, 'open').mockReturnValue(null);
        store = fakeAppStore(APPLE);
        store.manage.mockRejectedValue(new Error('No window'));
        await create();
        element.querySelector<HTMLAnchorElement>('a[appManageApple]')!.click();
        await settle();
        expect(opened).toHaveBeenCalledWith(
            'https://apps.apple.com/account/subscriptions',
            '_blank'
        );
        opened.mockRestore();
    });

    it("has the server look up what a guest bought once they've signed in", async () => {
        const told = () =>
            client.functions.invoke.mock.calls.filter(([, { body }]) => body.action === 'apple')
                .length;
        const again = () => TestBed.inject(AppStoreService).follow('me', tellServer);
        const tellServer = vi.fn(async () => true);
        store = fakeAppStore(APPLE);
        await create({ email: 'me@example.com' });
        expect(told()).toBeGreaterThan(0);

        // It couldn't be reached, so it's told again; then not until it's paid for again
        tellServer.mockResolvedValueOnce(false);
        await again();
        await again();
        await settle();
        await again();
        await settle();
        expect(tellServer).toHaveBeenCalledTimes(2);

        // Signed out, it may have gone to someone else and come back
        await TestBed.inject(AppStoreService).follow(null);
        await again();
        await settle();
        expect(tellServer).toHaveBeenCalledTimes(3);
    });

    it('has a row in You with no membership', async () => {
        await create({ page: AccountComponent });
        expect(text()).toContain('Membership');
    });

    it('deletes an account paying Apple, saying first that Apple goes on charging', async () => {
        const paid = { ...APPLE, by: 'apple' as const };
        await create({
            email: 'me@example.com',
            membership: { until: UNTIL, paid },
            page: LeavingComponent,
        });
        await press('Delete account');
        expect(element.querySelector('#account-delete-apple')?.textContent).toContain(
            'Apple goes on charging you'
        );
        expect(document.activeElement?.getAttribute('aria-describedby')).toBe(
            'account-delete-apple'
        );
        expect(text()).toContain('Delete my account');
    });

    it("asks RevenueCat nothing until Membership's been opened, then as the app opens", async () => {
        await create({ email: 'me@example.com', page: AccountComponent });
        // As on coming back to the app
        await TestBed.inject(AccountService).checkMembership();
        expect(store.follow).not.toHaveBeenCalled();
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        await create({ email: 'me@example.com' });
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();
        store = fakeAppStore(APPLE);

        await create({ email: 'me@example.com', page: AccountComponent });
        expect(store.follow).toHaveBeenLastCalledWith(expect.any(String));
        await TestBed.inject(AccountService).signOut();
        await settle();
        expect(store.follow).toHaveBeenLastCalledWith(null);
    });
});
