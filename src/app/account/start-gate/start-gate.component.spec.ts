import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { StartLock } from '../../shared/run/start-lock.service';
import {
    FakeAccountClient,
    fakeAccountClient,
    provideFakeAccountClient,
} from '../../shared/testing/fake-account-client';
import { fakeAppStore, provideFakeAppStore } from '../../shared/testing/fake-app-store';
import { fakeSyncStarter, provideFakeSyncStarter } from '../../shared/testing/fake-sync';
import { StartGateComponent } from './start-gate.component';

const DAY = 24 * 60 * 60 * 1000;
@Component({ template: '' })
class BlankPage {}

describe('StartGateComponent (MEM-7)', () => {
    let fixture: ComponentFixture<StartGateComponent>;
    let element: HTMLElement;
    let lock: StartLock;
    let started: number;

    async function create(client: FakeAccountClient, appStore = fakeAppStore()) {
        localStorage.setItem('members-only', 'on');
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: '**', component: BlankPage }]),
                provideFakeAccountClient(client),
                provideFakeAppStore(appStore),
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
    const text = () => element.querySelector('#start-gate-hint')?.textContent ?? '';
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
