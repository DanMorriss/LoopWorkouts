import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import {
    FakeAccountClient,
    fakeAccountClient,
    provideFakeAccountClient,
} from '../../shared/testing/fake-account-client';
import { fakeSyncStarter, provideFakeSyncStarter } from '../../shared/testing/fake-sync';
import { LeavingComponent } from '../leaving/leaving.component';
import type { Membership } from '../membership';
import { LEAVE_FOR } from './leave-for';
import { MembershipComponent } from './membership.component';

const UNTIL = Date.UTC(2027, 0, 4, 12);
const PAID = { until: UNTIL, renews: true, status: 'trialing', by: 'web' as const };
const OFFER = {
    status: 'open',
    trialDays: 7,
    plans: [
        { plan: 'monthly', amount: 299, currency: 'gbp' },
        { plan: 'yearly', amount: 2499, currency: 'gbp' },
    ],
};

describe('paying for a membership (MEM-3, MEM-4)', () => {
    let fixture: ComponentFixture<unknown>;
    let element: HTMLElement;
    let client: FakeAccountClient;
    /** The account's membership, as the server has it. */
    let membership: Membership | null;
    /** What the billing function answers to each thing asked; null when it can't be reached. */
    let answers: Record<string, unknown>;
    const leaveFor = vi.fn();

    async function create({ joined = false, page = MembershipComponent as Type<unknown> } = {}) {
        client = fakeAccountClient('me@example.com');
        client.rpc.mockImplementation(async (fn) => ({
            data: fn === 'my_membership' ? membership : null,
            error: null,
        }));
        client.functions.invoke.mockImplementation(async (_name, { body }) => {
            const answer = answers[body.action] ?? null;
            return { data: answer, error: answer ? null : { message: 'down' } };
        });
        TestBed.configureTestingModule({
            providers: [
                provideFakeAccountClient(client),
                provideFakeSyncStarter(fakeSyncStarter()),
                { provide: LEAVE_FOR, useValue: leaveFor },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        snapshot: {
                            queryParamMap: convertToParamMap(joined ? { joined: '' } : {}),
                        },
                    },
                },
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
    const asked = () => client.functions.invoke.mock.calls.map(([, { body }]) => body);
    const status = () =>
        element.querySelector('#membership-status')?.textContent?.replace(/\s+/g, ' ').trim();
    const alert = () => element.querySelector('[role="alert"]')?.textContent?.trim();

    beforeEach(() => {
        vi.setSystemTime(Date.UTC(2026, 11, 28, 12));
        membership = null;
        answers = { offer: OFFER };
        leaveFor.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
        fixture.destroy();
        element.remove();
        delete (globalThis as { Capacitor?: unknown }).Capacitor;
        localStorage.clear();
        sessionStorage.clear();
    });

    it("goes to Stripe's page for the plan picked", async () => {
        answers['join'] = { status: 'ok', url: 'https://checkout.stripe.com/pay' };
        await create();
        await press('Yearly');

        await press('Start free, then pay £24.99 a year');

        expect(asked()).toEqual([{ action: 'offer' }, { action: 'join', plan: 'yearly' }]);
        expect(leaveFor).toHaveBeenCalledWith('https://checkout.stripe.com/pay');
    });

    it('stays, saying so, when that page cannot be opened', async () => {
        await create();
        await press('Start free, then pay £2.99 a month');
        expect(alert()).toContain("The payment page couldn't be opened.");
        expect(leaveFor).not.toHaveBeenCalled();
    });

    it('says nothing of paying before it opens, or if it cannot tell', async () => {
        answers['offer'] = { status: 'closed' };
        await create();
        expect(element.querySelector('app-join')).toBeNull();
        expect(element.textContent).not.toContain('£');
        expect(element.querySelector('app-redeem-code')).not.toBeNull();
    });

    it('is not asked about by the iPhone and Android apps', async () => {
        (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true };
        await create();
        expect(asked()).toEqual([]);
        expect(element.textContent).toContain("There's no membership on this account.");
    });

    it('shows the membership, back from paying', async () => {
        await create({ joined: true });
        // Not there yet: Stripe's page came back first
        expect(alert()).toContain("You've joined, but your membership isn't showing yet.");
        expect(element.querySelector('app-join')).toBeNull();
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        answers['refresh'] = { status: 'ok' };
        membership = { until: UNTIL, paid: PAID };
        await create({ joined: true });

        expect(asked()).toContainEqual({ action: 'refresh' });
        expect(status()).toBe(
            "Your free trial ends on 4 January 2027, when you'll be charged for the first time."
        );
        expect(document.activeElement?.id).toBe('membership-status');
        // Its code would be used up alongside what's paid for
        expect(element.querySelector('app-redeem-code')).toBeNull();
    });

    it('cancels, asking first, and can be kept after all', async () => {
        membership = { until: UNTIL, paid: PAID };
        answers['cancel'] = answers['keep'] = { status: 'ok' };
        await create();

        await press('Cancel membership');
        expect(document.activeElement?.id).toBe('membership-cancel-warning');
        await press('Keep it');
        expect(document.activeElement?.id).toBe('membership-cancel');
        expect(asked()).toEqual([]);

        await press('Cancel membership');
        membership = { until: UNTIL, paid: { ...PAID, renews: false } };
        await press('Cancel membership');
        expect(asked()).toEqual([{ action: 'cancel' }]);
        expect(status()).toBe(
            "Your membership is cancelled. You have it until 4 January 2027, and won't be charged again."
        );
        expect(document.activeElement?.id).toBe('membership-status');

        membership = { until: UNTIL, paid: PAID };
        await press('Keep my membership');
        expect(status()).toContain('Your free trial ends on');
    });

    it('says how long a code gives, used after cancelling', async () => {
        const later = Date.UTC(2028, 0, 4, 12);
        membership = { until: later, paid: { ...PAID, renews: false } };
        await create();
        expect(status()).toBe('Your membership is free until 4 January 2028.');
    });

    it('says when it could not be cancelled', async () => {
        membership = { until: UNTIL, paid: PAID };
        await create();
        await press('Cancel membership');
        await press('Cancel membership');
        expect(alert()).toContain("That couldn't be done, and nothing's changed.");
        expect(status()).toContain('Your free trial ends on');
        expect(document.activeElement?.id).toBe('membership-cancel');
    });

    it('says so once one it remembers was due to renew, and the server cannot say', async () => {
        membership = { until: UNTIL, paid: { ...PAID, status: 'active' } };
        await create();
        expect(status()).toBe('Your membership renews on 4 January 2027.');
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        vi.setSystemTime(UNTIL + 1);
        await create();
        expect(status()).toBe(
            'Your membership was due to be paid for on 4 January 2027. Connect to the internet to check that it was.'
        );
    });

    it("opens Stripe's page for the card, but not from the apps, which can cancel", async () => {
        membership = { until: UNTIL, paid: { ...PAID, status: 'past_due' } };
        answers['manage'] = { status: 'ok', url: 'https://billing.stripe.com/p' };
        await create();
        expect(status()).toContain("Your last payment didn't go through.");
        await press('Card and receipts');
        expect(leaveFor).toHaveBeenCalledWith('https://billing.stripe.com/p');
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true };
        await create();
        expect(element.textContent).not.toContain('Card and receipts');
        expect(element.textContent).toContain('Cancel membership');
    });

    it('has to be cancelled before the account is deleted', async () => {
        const remove = () => element.querySelector('#account-delete');
        membership = { until: UNTIL, paid: PAID };
        await create({ page: LeavingComponent });
        expect(remove()).toBeNull();
        expect(element.querySelector('a[href="/account/membership"]')).not.toBeNull();
        fixture.destroy();
        element.remove();
        TestBed.resetTestingModule();

        membership = { until: UNTIL, paid: { ...PAID, renews: false } };
        await create({ page: LeavingComponent });
        expect(remove()).not.toBeNull();
    });
});
