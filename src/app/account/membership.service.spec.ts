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

    it("looks up the account's on signing in, and forgets it on signing out", async () => {
        rpc.mockResolvedValue({ data: { until: 1000 }, error: null });

        await membership.signedIn(client);
        expect(rpc).toHaveBeenCalledWith('my_membership');
        expect(membership.current()).toEqual({ until: 1000 });

        membership.signedOut();
        expect(membership.current()).toBeUndefined();
    });

    it('tells free for good from none', async () => {
        rpc.mockResolvedValue({ data: { until: null }, error: null });
        await membership.signedIn(client);
        expect(membership.current()).toEqual({ until: null });

        rpc.mockResolvedValue({ data: null, error: null });
        await membership.signedIn(client);
        expect(membership.current()).toBeNull();
    });

    it('has what Stripe says of one paid for on the website (MEM-4)', async () => {
        const paid = { until: 1000, renews: true, status: 'trialing' };
        rpc.mockResolvedValue({ data: { until: 1000, paid }, error: null });
        await membership.signedIn(client);
        // The server didn't always say who takes the payments
        expect(membership.current()).toEqual({ until: 1000, paid: { ...paid, by: 'web' } });

        rpc.mockResolvedValue({
            data: { until: 1000, paid: { ...paid, by: 'apple' } },
            error: null,
        });
        await membership.signedIn(client);
        expect(membership.current()).toEqual({ until: 1000, paid: { ...paid, by: 'apple' } });

        rpc.mockResolvedValue({ data: { until: 1000, paid: null }, error: null });
        await membership.signedIn(client);
        expect(membership.current()).toEqual({ until: 1000 });
    });

    it("leaves it unknown when it can't be looked up", async () => {
        rpc.mockRejectedValue(new Error('offline'));
        await membership.signedIn(client);
        expect(membership.current()).toBeUndefined();

        rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
        await membership.signedIn(client);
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
});
