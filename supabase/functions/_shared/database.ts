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
                .limit(1);
            if (error) {
                throw error;
            }
            return data.length > 0;
        },
        async save(subscription) {
            const { error } = await client.rpc('save_subscription', subscription);
            if (error) {
                throw error;
            }
        },
    };
}
