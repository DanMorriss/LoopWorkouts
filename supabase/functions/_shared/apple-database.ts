import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppleDatabase } from './revenuecat.ts';
import type { Database } from './subscription.ts';

/** The parts of the database about Apple's memberships, with Supabase's secret key. */
export function appleDatabaseOf(
    client: SupabaseClient,
    { emailOf }: Pick<Database, 'emailOf'>
): AppleDatabase {
    return {
        emailOf,
        async saveApple(membership) {
            const { error } = await client.rpc('save_apple_membership', membership);
            if (error) {
                throw error;
            }
        },
        async appleToCheck() {
            const { data, error } = await client
                .from('memberships')
                .select('user_id')
                .eq('source', 'apple')
                .eq('renews', true)
                .lt('ends_at', new Date().toISOString())
                .order('checked_at')
                .limit(200);
            if (error) {
                throw error;
            }
            return data.map(({ user_id }) => user_id);
        },
        async accountsDeleted() {
            const { data, error } = await client
                .from('revenuecat_deletions')
                .select('user_id')
                .order('deleted_at')
                .limit(200);
            if (error) {
                throw error;
            }
            return data.map(({ user_id }) => user_id);
        },
        async forgotten(account) {
            const { error } = await client
                .from('revenuecat_deletions')
                .delete()
                .eq('user_id', account);
            if (error) {
                throw error;
            }
        },
    };
}
