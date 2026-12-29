import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
    accountsOf,
    answerRevenueCat,
    type AppleDatabase,
    type AppleSubscription,
    revenueCat,
    type SavedApple,
    syncApple,
    tidyApple,
    toSavedApple,
} from './revenuecat.ts';

// Memberships from Apple, against stand-ins for RevenueCat and the database

const SAM = '0b9e2a34-1111-4222-8333-444455556666';
const ALEX = '7c1d5f60-aaaa-4bbb-8ccc-ddddeeeeffff';
const GUEST = '$RCAnonymousID:8a7b6c5d4e3f';
const PASSWORD = 'let-me-in';
const NOW = new Date('2027-01-10T12:00:00Z');
const SOON = '2027-01-14T12:00:00Z';

function subscription(changes: Partial<AppleSubscription> = {}): AppleSubscription {
    return {
        store: 'app_store',
        is_sandbox: false,
        period_type: 'normal',
        original_purchase_date: '2027-01-07T12:00:00Z',
        purchase_date: '2027-01-07T12:00:00Z',
        expires_date: SOON,
        grace_period_expires_date: null,
        unsubscribe_detected_at: null,
        billing_issues_detected_at: null,
        refunded_at: null,
        ...changes,
    };
}

describe('toSavedApple', () => {
    const real = (...subscriptions: AppleSubscription[]) =>
        toSavedApple(SAM, subscriptions, NOW).find(({ is_live }) => is_live)!;

    it('keeps when it ends and whether it renews', () => {
        assert.deepEqual(real(subscription()), {
            account: SAM,
            is_live: true,
            asked_at: NOW.toISOString(),
            apple_status: 'active',
            will_renew: true,
            started: '2027-01-07T12:00:00.000Z',
            ends: '2027-01-14T12:00:00.000Z',
        });
    });

    it('knows a trial, a cancelled one, a failed payment, a refund and one that has ended', () => {
        const said = (changes: Partial<AppleSubscription>) => {
            const { apple_status, will_renew, ends } = real(subscription(changes));
            return [apple_status, will_renew, ends];
        };
        const soon = '2027-01-14T12:00:00.000Z';
        assert.deepEqual(said({ period_type: 'TRIAL' }), ['trialing', true, soon]);
        assert.deepEqual(said({ unsubscribe_detected_at: '2027-01-08T12:00:00Z' }), [
            'active',
            false,
            soon,
        ]);
        // Past its end, but in the days Apple gives to pay
        assert.deepEqual(
            said({
                expires_date: '2027-01-09T12:00:00Z',
                grace_period_expires_date: SOON,
                billing_issues_detected_at: '2027-01-09T12:00:00Z',
            }),
            ['past_due', true, soon]
        );
        assert.deepEqual(said({ refunded_at: '2027-01-09T12:00:00Z' }), [
            'refunded',
            false,
            '2027-01-09T12:00:00.000Z',
        ]);
        assert.deepEqual(said({ expires_date: '2027-01-09T12:00:00Z' }), [
            'expired',
            false,
            '2027-01-09T12:00:00.000Z',
        ]);
    });

    it('takes the one that lasts longest, after changing plan', () => {
        const year = subscription({ expires_date: '2028-01-07T12:00:00Z' });
        assert.equal(real(subscription(), year).ends, '2028-01-07T12:00:00.000Z');
    });

    it('keeps pretend purchases apart, and leaves out other shops', () => {
        const [live, pretend] = toSavedApple(
            SAM,
            [subscription({ is_sandbox: true }), subscription({ store: 'promotional' })],
            NOW
        );
        assert.equal(live.apple_status, undefined);
        assert.deepEqual([pretend.is_live, pretend.apple_status], [false, 'active']);
    });
});

describe('accountsOf', () => {
    it('finds everyone a message names, once, but not guests', () => {
        assert.deepEqual(
            accountsOf({ app_user_id: SAM, original_app_user_id: GUEST, aliases: [GUEST, SAM] }),
            [SAM]
        );
        assert.deepEqual(accountsOf({ transferred_from: [GUEST, SAM], transferred_to: [ALEX] }), [
            SAM,
            ALEX,
        ]);
        assert.deepEqual(accountsOf({ app_user_id: '../secrets' }), []);
    });
});

describe('with the database', () => {
    let has: Record<string, AppleSubscription[]>;
    let saved: SavedApple[];
    let gone: string[];
    let toCheck: string[];
    let deleted: string[];
    let forgotten: string[];
    let failing: boolean;

    const store = {
        subscriptionsOf: async (account: string) => {
            if (failing) {
                throw new Error('down');
            }
            return has[account] ?? [];
        },
        forget: async (account: string) => {
            if (failing) {
                throw new Error('down');
            }
            forgotten.push(account);
        },
    };
    const database: AppleDatabase = {
        emailOf: async (account) => (gone.includes(account) ? null : 'me@example.com'),
        saveApple: async (membership) => void saved.push(membership),
        appleToCheck: async () => toCheck,
        accountsDeleted: async () => [...deleted],
        forgotten: async (account) => {
            deleted = deleted.filter((each) => each !== account);
        },
    };
    const tell = (body: unknown, password: string | null = PASSWORD) =>
        answerRevenueCat(
            new Request('https://example.com', {
                method: 'POST',
                headers: password === null ? {} : { authorization: password },
                body: typeof body === 'string' ? body : JSON.stringify(body),
            }),
            store,
            database,
            PASSWORD
        );

    beforeEach(() => {
        has = {};
        saved = [];
        gone = [];
        toCheck = [];
        deleted = [];
        forgotten = [];
        failing = false;
    });

    it('turns away anyone without the password', async () => {
        for (const password of [null, '', 'guess']) {
            assert.equal((await tell({ event: { app_user_id: SAM } }, password)).status, 401);
        }
        assert.deepEqual(saved, []);
    });

    it('asks what someone has now, whatever the message says', async () => {
        has[SAM] = [subscription({ expires_date: '2999-01-01T00:00:00Z' })];
        const answer = await tell({ event: { type: 'EXPIRATION', app_user_id: SAM } });
        assert.equal(answer.status, 200);
        assert.deepEqual(
            saved.map(({ is_live, apple_status }) => [is_live, apple_status]),
            [
                [true, 'active'],
                [false, undefined],
            ]
        );
    });

    it('looks up an account that says it has one, bought as a guest', async () => {
        has[SAM] = [subscription({ is_sandbox: true, expires_date: '2999-01-01T00:00:00Z' })];
        await syncApple(SAM, store, database);
        assert.deepEqual(
            saved.map(({ account, is_live, apple_status }) => [account, is_live, apple_status]),
            [
                [SAM, true, undefined],
                [SAM, false, 'active'],
            ]
        );
    });

    it('keeps both sides of one moved between accounts', async () => {
        has[ALEX] = [subscription({ expires_date: '2999-01-01T00:00:00Z' })];
        await tell({
            event: { type: 'TRANSFER', transferred_from: [SAM], transferred_to: [ALEX] },
        });
        assert.deepEqual(
            saved.filter(({ is_live }) => is_live).map((each) => [each.account, each.apple_status]),
            [
                [SAM, undefined],
                [ALEX, 'active'],
            ]
        );
    });

    it("doesn't ask about guests or a deleted account", async () => {
        gone = [SAM];
        assert.equal((await tell({ event: { app_user_id: GUEST, aliases: [SAM] } })).status, 200);
        assert.deepEqual(saved, []);
    });

    it('has it sent again when it could not be kept, but not when it makes no sense', async (t) => {
        t.mock.method(console, 'error', () => undefined);
        failing = true;
        assert.equal((await tell({ event: { app_user_id: SAM } })).status, 500);
        assert.equal((await tell('not json')).status, 400);
        assert.equal((await tell({})).status, 400);
    });

    it('asks about one that should have renewed, and forgets deleted accounts', async () => {
        toCheck = [SAM];
        deleted = [ALEX];
        assert.equal(await tidyApple(store, database), 0);
        assert.equal(saved[0].account, SAM);
        assert.deepEqual([forgotten, deleted], [[ALEX], []]);
    });

    it('leaves them for next time when RevenueCat is down', async (t) => {
        t.mock.method(console, 'error', () => undefined);
        toCheck = [SAM];
        deleted = [ALEX];
        failing = true;
        assert.equal(await tidyApple(store, database), 2);
        assert.deepEqual(deleted, [ALEX]);
    });

    it('has nothing to forget before RevenueCat is set up', async () => {
        toCheck = [SAM];
        deleted = [ALEX];
        assert.equal(await tidyApple(null, database), 0);
        assert.deepEqual([saved, deleted], [[], []]);
    });
});

describe('revenueCat', () => {
    it('asks with its key, and treats one it never knew as forgotten', async () => {
        const asked: unknown[][] = [];
        let status = 200;
        const store = revenueCat('secret', async (url, options) => {
            asked.push([options?.method, url, options?.headers]);
            return new Response(
                JSON.stringify({ subscriber: { subscriptions: { yearly: subscription() } } }),
                { status }
            );
        });
        assert.deepEqual(await store.subscriptionsOf(SAM), [subscription()]);
        assert.deepEqual(asked[0], [
            'GET',
            `https://api.revenuecat.com/v1/subscribers/${SAM}`,
            { authorization: 'Bearer secret' },
        ]);
        status = 404;
        await store.forget(SAM);
        status = 500;
        await assert.rejects(store.forget(SAM));
        await assert.rejects(store.subscriptionsOf(SAM));
    });
});
