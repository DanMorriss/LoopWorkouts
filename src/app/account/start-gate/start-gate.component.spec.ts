import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { StartLock } from '../../shared/run/start-lock.service';
import { APP_STORE } from '../../shared/native/app-store';
import {
    FakeAccountClient,
    fakeAccountClient,
    provideFakeAccountClient,
} from '../../shared/testing/fake-account-client';
import { fakeAppStore, provideFakeAppStore } from '../../shared/testing/fake-app-store';
import { fakeSyncStarter, provideFakeSyncStarter } from '../../shared/testing/fake-sync';
import { CHECK_MEMBERSHIP_MS } from '../account.service';
import { StartGateComponent } from './start-gate.component';

const DAY = 24 * 60 * 60 * 1000;
@Component({ template: '' })
class BlankPage {}

describe('StartGateComponent (MEM-7)', () => {
    let fixture: ComponentFixture<StartGateComponent>;
    let element: HTMLElement;
    let lock: StartLock;
    let started: number;

    async function create(
        client: FakeAccountClient,
        appStore: ReturnType<typeof fakeAppStore> | null = fakeAppStore()
    ) {
        localStorage.setItem('members-only', 'on');
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: '**', component: BlankPage }]),
                provideFakeAccountClient(client),
                appStore ? provideFakeAppStore(appStore) : { provide: APP_STORE, useValue: null },
                provideFakeSyncStarter(fakeSyncStarter()),
            ],
        });
        lock = TestBed.inject(StartLock);
        started = 0;
        fixture = TestBed.createComponent(StartGateComponent);
        element = fixture.nativeElement;
        document.body.appendChild(element);
        await settle();
    }
    async function settle() {
        for (let i = 0; i < 5; i++) {
            await fixture.whenStable();
            await new Promise((resolve) => setTimeout(resolve));
        }
    }
    async function pressStart() {
        void lock.start(() => void started++);
        await settle();
    }
    const title = () => element.querySelector('h2')?.textContent?.trim();
    const text = () =>
        (element.querySelector('#start-gate-hint')?.textContent ?? '').replace(/\s+/g, ' ');
    const answer = (client: FakeAccountClient, membership: unknown, error: unknown = null) =>
        client.rpc.mockImplementation(async () => ({ data: membership, error }));
    const paid = (until: number, renews: boolean) => ({
        until,
        paid: { until, renews, status: 'active', by: 'web' as const },
    });

    beforeEach(() => localStorage.clear());
    afterEach(() => {
        fixture.destroy();
        element.remove();
        localStorage.clear();
    });

    it("starts a member's workout at once, asking nobody", async () => {
        const client = fakeAccountClient('me@example.com', { membership: { until: null } });
        await create(client);
        client.rpc.mockClear();

        await pressStart();
        expect(started).toBe(1);
        expect(title()).toBeUndefined();
        expect(client.rpc).not.toHaveBeenCalled();
    });

    it('tells a guest they need one, and that they can sign in to one', async () => {
        await create(fakeAccountClient());

        await pressStart();
        expect(started).toBe(0);
        expect(title()).toBe('You need a membership to start');
        expect(document.activeElement?.id).toBe('start-gate-title');
        expect(text()).toContain('sign in to use it here');

        element.querySelector<HTMLAnchorElement>('a.btn-main')!.click();
        await settle();
        expect(TestBed.inject(Router).url).toBe('/account/membership');
        expect(title()).toBeUndefined();
        expect(lock.asked()).toBeNull();
    });

    it('looks again for an account without one, as it may have just joined', async () => {
        const client = fakeAccountClient('me@example.com');
        await create(client);
        await pressStart();
        expect(title()).toBe('You need a membership to start');
        expect(text()).not.toContain('sign in');
        element.querySelector<HTMLElement>('.dialog-overlay')!.click();
        await settle();
        expect(title()).toBeUndefined();

        answer(client, { until: null });
        await pressStart();
        expect(started).toBe(1);
        expect(title()).toBeUndefined();
    });

    it('starts offline through the grace of one that renews, and not once it has gone', async () => {
        const remember = (until: number, renews: boolean) =>
            localStorage.setItem(
                'membership',
                JSON.stringify({ account: 'user-me', membership: paid(until, renews) })
            );
        remember(Date.now() - 2 * DAY, true);
        await create(fakeAccountClient(null, { offline: true }));
        await pressStart();
        expect(started).toBe(1);

        fixture.destroy();
        TestBed.resetTestingModule();
        remember(Date.now() - 4 * DAY, true);
        await create(fakeAccountClient(null, { offline: true }));
        await pressStart();
        expect(started).toBe(0);
        expect(title()).toBe("Your membership couldn't be checked");
    });

    it("says when it can't be checked, and starts once trying again finds it", async () => {
        const client = fakeAccountClient('me@example.com');
        answer(client, null, { message: 'offline' });
        await create(client);
        await pressStart();
        expect(title()).toBe("Your membership couldn't be checked");

        answer(client, { until: null });
        element.querySelector<HTMLButtonElement>('button.btn-main')!.click();
        await settle();
        expect(started).toBe(1);
        expect(title()).toBeUndefined();
    });

    it('turns down one that ended with the app still open', async () => {
        const client = fakeAccountClient('me@example.com', {
            membership: paid(Date.now() - 1000, false),
        });
        await create(client);
        answer(client, null);
        await pressStart();
        expect(started).toBe(0);
        expect(title()).toBe('You need a membership to start');
    });

    it("doesn't start it if it's closed while still checking", async () => {
        const client = fakeAccountClient('me@example.com');
        await create(client);
        let found = (_answer: { data: unknown; error: unknown }) => {};
        client.rpc.mockImplementation(() => new Promise((resolve) => (found = resolve)));
        await pressStart();
        expect(title()).toBe('Checking your membership…');

        element.querySelector<HTMLElement>('.dialog-overlay')!.click();
        found({ data: { until: null }, error: null });
        await settle();
        expect(started).toBe(0);
        expect(title()).toBeUndefined();
    });

    it("starts a guest's who pays Apple on this iPhone (MEM-6)", async () => {
        localStorage.setItem('app-store-used', '1');
        const until = Date.now() + DAY;
        await create(fakeAccountClient(), fakeAppStore({ until, renews: true, status: 'active' }));
        await pressStart();
        expect(started).toBe(1);
    });

    describe('on an iPhone that has never opened Membership (MEM-6)', () => {
        const NEEDED = 'You need a membership to start';
        const ELSEWHERE = 'You already have a membership';
        const UNCHECKED = "Your membership couldn't be checked";
        const apple = () => ({ until: Date.now() + DAY, renews: true, status: 'active' });
        const offline = async () => {
            throw new Error('offline');
        };
        let appStore: ReturnType<typeof fakeAppStore>;
        beforeEach(() => (appStore = fakeAppStore()));

        it('starts one RevenueCat has as theirs, asking nothing until Start', async () => {
            appStore.set(apple());
            await create(fakeAccountClient('me@example.com'), appStore);
            expect(appStore.follow).not.toHaveBeenCalled();

            await pressStart();
            expect(started).toBe(1);
            expect(title()).toBeUndefined();
            expect(appStore.follow).toHaveBeenLastCalledWith(expect.any(String));
            expect(appStore.subscribed).not.toHaveBeenCalled();
        });

        it("asks nothing of it for a member, or one the account's found to be", async () => {
            const client = fakeAccountClient('me@example.com');
            await create(client, appStore);
            answer(client, { until: null });
            await pressStart();
            await pressStart();
            expect(started).toBe(2);
            expect(appStore.follow).not.toHaveBeenCalled();
            expect(appStore.subscribed).not.toHaveBeenCalled();
        });

        it("says a guest has one on their Apple Account, and doesn't restore it", async () => {
            appStore.subscribed.mockResolvedValue(true);
            await create(fakeAccountClient(), appStore);
            await pressStart();
            expect(started).toBe(0);
            expect(title()).toBe(ELSEWHERE);
            expect(document.activeElement?.id).toBe('start-gate-title');
            expect(text()).toContain('sign in to that account. If not, restore it.');
            expect(text()).not.toMatch(/\bcode\b|website/);
            expect(appStore.restore).not.toHaveBeenCalled();
            expect(appStore.refresh).not.toHaveBeenCalled();

            element.querySelector<HTMLAnchorElement>('a.btn-main')!.click();
            await settle();
            expect(TestBed.inject(Router).url).toBe('/account/membership');
        });

        it('says restoring moves it, to someone signed in', async () => {
            appStore.subscribed.mockResolvedValue(true);
            await create(fakeAccountClient('me@example.com'), appStore);
            await pressStart();
            expect(title()).toBe(ELSEWHERE);
            expect(text()).toContain("it isn't kept with me@example.com. Restoring it");
        });

        it('says they need one when Apple has none either', async () => {
            await create(fakeAccountClient(), appStore);
            await pressStart();
            expect(appStore.subscribed).toHaveBeenCalledOnce();
            expect(title()).toBe(NEEDED);
        });

        it("goes by what RevenueCat says now, when it remembers one that's since renewed", async () => {
            appStore.subscribed.mockResolvedValue(true);
            appStore.latest.mockImplementation(async () => apple());
            await create(fakeAccountClient(), appStore);
            await pressStart();
            expect(started).toBe(1);
        });

        it("says it couldn't be checked when RevenueCat or Apple can't be asked", async () => {
            appStore.subscribed.mockResolvedValue(true);
            appStore.follow.mockImplementationOnce(offline);
            await create(fakeAccountClient(), appStore);
            await pressStart();
            expect(title()).toBe(UNCHECKED);

            const tryAgain = async () => {
                element.querySelector<HTMLButtonElement>('button.btn-main')!.click();
                await settle();
            };
            // It remembers there being none, but can't be asked now
            appStore.latest.mockImplementationOnce(offline);
            await tryAgain();
            expect(title()).toBe(UNCHECKED);

            appStore.subscribed.mockImplementationOnce(offline);
            await tryAgain();
            expect(title()).toBe(UNCHECKED);

            await tryAgain();
            expect(title()).toBe(ELSEWHERE);
            expect(started).toBe(0);
        });

        it("starts Apple's when the account can't be reached, and otherwise says so", async () => {
            const client = fakeAccountClient('me@example.com');
            answer(client, null, { message: 'offline' });
            appStore.subscribed.mockResolvedValue(true);
            await create(client, appStore);
            await pressStart();
            expect(title()).toBe(UNCHECKED);

            appStore.set(apple());
            element.querySelector<HTMLButtonElement>('button.btn-main')!.click();
            await settle();
            expect(started).toBe(1);
        });

        it('waits no longer for it than for the account', async () => {
            appStore.follow.mockImplementation(() => new Promise(() => {}));
            await create(fakeAccountClient(), appStore);
            vi.useFakeTimers();
            try {
                void lock.start(() => void started++);
                await vi.advanceTimersByTimeAsync(CHECK_MEMBERSHIP_MS - 100);
                expect(title()).toBe('Checking your membership…');
                await vi.advanceTimersByTimeAsync(200);
                expect(title()).toBe(UNCHECKED);
            } finally {
                vi.useRealTimers();
            }
        });
    });

    it('keeps nothing of the App Store where nothing is sold through it', async () => {
        await create(fakeAccountClient(), null);
        await pressStart();
        expect(title()).toBe('You need a membership to start');
        expect(localStorage.getItem('app-store-used')).toBeNull();
    });
});

describe('StartLock (MEM-7)', () => {
    afterEach(() => localStorage.clear());

    it('is off for now, so everything starts at once', () => {
        localStorage.clear();
        const lock = TestBed.inject(StartLock);
        let started = 0;
        void lock.start(() => void started++);
        expect(lock.on).toBe(false);
        expect(started).toBe(1);
        expect(lock.asked()).toBeNull();
    });
});
