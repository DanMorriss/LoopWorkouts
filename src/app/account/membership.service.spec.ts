import { TestBed } from '@angular/core/testing';
import type { AccountClient } from './account-client';
import { MembershipService } from './membership.service';

describe('MembershipService (MEM-1, MEM-2)', () => {
    let membership: MembershipService;
    const rpc = vi.fn(
        async (_fn: string, _args?: unknown): Promise<{ data: unknown; error: unknown }> => ({
            data: null,
            error: null,
        })
    );
    const client = { rpc } as unknown as AccountClient;

    beforeEach(() => {
        rpc.mockReset();
        rpc.mockResolvedValue({ data: null, error: null });
        membership = TestBed.inject(MembershipService);
    });
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
    });

    it("looks up the account's on signing in, and forgets it on signing out", async () => {
        rpc.mockResolvedValue({ data: { until: 1000 }, error: null });

        await membership.signedIn(client, 'me');
        expect(rpc).toHaveBeenCalledWith('my_membership');
        expect(membership.current()).toEqual({ until: 1000 });

        membership.signedOut();
        expect(membership.current()).toBeUndefined();
    });

    it('tells free for good from none', async () => {
        rpc.mockResolvedValue({ data: { until: null }, error: null });
        await membership.signedIn(client, 'me');
        expect(membership.current()).toEqual({ until: null });

        rpc.mockResolvedValue({ data: null, error: null });
        await membership.signedIn(client, 'me');
        expect(membership.current()).toBeNull();
    });

    it('has what Stripe says of one paid for on the website (MEM-4)', async () => {
        const paid = { until: 1000, renews: true, status: 'trialing' };
        rpc.mockResolvedValue({ data: { until: 1000, paid }, error: null });
        await membership.signedIn(client, 'me');
        // The server didn't always say who takes the payments
        expect(membership.current()).toEqual({ until: 1000, paid: { ...paid, by: 'web' } });

        rpc.mockResolvedValue({
            data: { until: 1000, paid: { ...paid, by: 'apple' } },
            error: null,
        });
        await membership.signedIn(client, 'me');
        expect(membership.current()).toEqual({ until: 1000, paid: { ...paid, by: 'apple' } });

        rpc.mockResolvedValue({ data: { until: 1000, paid: null }, error: null });
        await membership.signedIn(client, 'me');
        expect(membership.current()).toEqual({ until: 1000 });
    });

    it("leaves it unknown when it can't be looked up", async () => {
        rpc.mockRejectedValue(new Error('offline'));
        await membership.signedIn(client, 'me');
        expect(membership.current()).toBeUndefined();

        rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
        await membership.signedIn(client, 'me');
        expect(membership.current()).toBeUndefined();
    });

    it('uses a code, and takes the membership it gives', async () => {
        rpc.mockResolvedValue({
            data: { status: 'redeemed', membership: { until: null } },
            error: null,
        });

        expect(await membership.redeem(client, 'K7QM-2XVD-9RTA')).toBe('redeemed');
        expect(rpc).toHaveBeenCalledWith('redeem_membership_code', {
            typed_code: 'K7QM-2XVD-9RTA',
        });
        expect(membership.current()).toEqual({ until: null });
    });

    it('says when a code is turned down, keeping what the account has', async () => {
        rpc.mockResolvedValue({
            data: { status: 'used', membership: { until: 1000 } },
            error: null,
        });

        expect(await membership.redeem(client, 'K7QM-2XVD-9RTA')).toBe('used');
        expect(membership.current()).toEqual({ until: 1000 });
    });

    it("fails, changing nothing, when the server can't be reached or makes no sense", async () => {
        rpc.mockRejectedValue(new Error('offline'));
        expect(await membership.redeem(client, 'K7QM-2XVD-9RTA')).toBe('failed');

        rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
        expect(await membership.redeem(client, 'K7QM-2XVD-9RTA')).toBe('failed');

        rpc.mockResolvedValue({ data: { status: 'constructor' }, error: null });
        expect(await membership.redeem(client, 'K7QM-2XVD-9RTA')).toBe('failed');
        expect(membership.current()).toBeUndefined();
    });

    describe('remembered on this device', () => {
        const DAY = 24 * 60 * 60 * 1000;
        const NOW = Date.UTC(2027, 0, 1, 12);
        const UNTIL = NOW + 2 * DAY;
        const renewing = {
            until: UNTIL,
            paid: { until: UNTIL, renews: true, status: 'active', by: 'web' },
        };
        const ending = { ...renewing, paid: { ...renewing.paid, renews: false } };

        beforeEach(() => vi.setSystemTime(NOW));

        /** The app opened again, `later` ms on from NOW. */
        function reopen(later = 0) {
            vi.setSystemTime(NOW + later);
            TestBed.resetTestingModule();
            membership = TestBed.inject(MembershipService);
        }
        async function lookedUp(data: unknown, account = 'me') {
            rpc.mockResolvedValue({ data, error: null });
            await membership.signedIn(client, account);
        }

        it("is there as the app opens, and stays when it can't be looked up", async () => {
            await lookedUp(renewing);
            reopen();
            expect(membership.current()).toEqual(renewing);

            rpc.mockRejectedValue(new Error('offline'));
            await membership.signedIn(client, 'me');
            expect(membership.current()).toEqual(renewing);
        });

        it('has 3 days of grace after it was due to renew', async () => {
            await lookedUp(renewing);
            reopen(5 * DAY - 1);
            expect(membership.current()).toEqual(renewing);
            reopen(5 * DAY);
            expect(membership.current()).toBeUndefined();
        });

        it("has none if it doesn't renew, and is for good if it's free for good", async () => {
            await lookedUp(ending);
            reopen(2 * DAY - 1);
            expect(membership.current()).toEqual(ending);
            reopen(2 * DAY);
            expect(membership.current()).toBeUndefined();

            await lookedUp({ until: null });
            reopen(5000 * DAY);
            expect(membership.current()).toEqual({ until: null });
        });

        it("runs out while the app's open too, once it can't be looked up again", async () => {
            await lookedUp(ending);
            vi.setSystemTime(NOW + 2 * DAY);
            rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
            await membership.lookUp(client);
            expect(membership.current()).toBeUndefined();
        });

        it('has one from a code', async () => {
            await lookedUp(null);
            rpc.mockResolvedValue({
                data: { status: 'redeemed', membership: { until: UNTIL } },
                error: null,
            });
            await membership.redeem(client, 'K7QM-2XVD-9RTA');
            reopen();
            expect(membership.current()).toEqual({ until: UNTIL });
        });

        it('is forgotten once the server says there is none, or on signing out', async () => {
            await lookedUp(renewing);
            await lookedUp(null);
            reopen();
            expect(membership.current()).toBeUndefined();

            await lookedUp(renewing);
            membership.signedOut();
            reopen();
            expect(membership.current()).toBeUndefined();
        });

        it("isn't given to another account", async () => {
            await lookedUp(renewing);
            reopen();
            rpc.mockRejectedValue(new Error('offline'));
            await membership.signedIn(client, 'sam');
            expect(membership.current()).toBeUndefined();
            reopen();
            expect(membership.current()).toBeUndefined();
        });

        it("isn't kept if they've signed out before the answer comes", async () => {
            let answer!: (result: { data: unknown; error: unknown }) => void;
            rpc.mockReturnValue(new Promise((resolve) => (answer = resolve)));
            const looking = membership.signedIn(client, 'me');
            membership.signedOut();
            answer({ data: renewing, error: null });
            await looking;
            expect(membership.current()).toBeUndefined();
            reopen();
            expect(membership.current()).toBeUndefined();
        });

        it('ignores anything in storage that makes no sense', () => {
            for (const nonsense of ['{', 'null', '[]', '{"account":"me"}', '{"membership":{}}']) {
                localStorage.setItem('membership', nonsense);
                reopen();
                expect(membership.current(), nonsense).toBeUndefined();
            }
        });
    });
});
