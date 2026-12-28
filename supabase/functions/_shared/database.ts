import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './subscription.ts';

/** The database, as the functions reach it with Supabase's secret key. */
export function databaseOf(client: SupabaseClient): Database {
    return {
        async customerOf(account, live) {
            const { data, error } = await client
                .from('stripe_customers')
                .select('customer_id')
                .eq('user_id', account)
                .eq('live', live)
                .maybeSingle();
            if (error) {
                throw error;
            }
            return data?.customer_id ?? null;
        },
        async keepCustomer(account, live, customer) {
            const { error } = await client
                .from('stripe_customers')
                .upsert(
                    { user_id: account, live, customer_id: customer },
                    { onConflict: 'user_id,live', ignoreDuplicates: true }
                );
            if (error) {
                throw error;
            }
        },
        async isMember(account) {
            const now = new Date().toISOString();
            const { data, error } = await client
                .from('memberships')
                .select('id')
                .eq('user_id', account)
                .or(`ends_at.is.null,ends_at.gt.${now}`)
                // A pretend purchase from TestFlight isn't one here (my_membership())
                .or('source.neq.apple,live.is.true')
                .limit(1);
            if (error) {
                throw error;
            }
            return data.length > 0;
        },
        async emailOf(account) {
            const { data, error } = await client.auth.admin.getUserById(account);
            if (error && error.status !== 404) {
                throw error;
            }
            return data.user?.email ?? null;
        },
        async emailsSent(subscription) {
            const { data, error } = await client
                .from('membership_emails')
                .select('key')
                .eq('subscription_id', subscription);
            if (error) {
                throw error;
            }
            return data.map(({ key }) => key);
        },
        async keepEmail(email) {
            const { error } = await client
                .from('membership_emails')
                .upsert(email, { onConflict: 'subscription_id,key', ignoreDuplicates: true });
            if (error) {
                throw error;
            }
        },
        async subscriptionsToCheck(live) {
            // Those over a week ago have had what they'll get
            const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
            const { data, error } = await client
                .from('memberships')
                .select('subscription_id')
                .eq('source', 'web')
                .eq('live', live)
                .gt('ends_at', since)
                .order('checked_at')
                .limit(200);
            if (error) {
                throw error;
            }
            return data.map(({ subscription_id }) => subscription_id);
        },
        async save(subscription) {
            const { error } = await client.rpc('save_subscription', subscription);
            if (error) {
                throw error;
            }
        },
    };
}
