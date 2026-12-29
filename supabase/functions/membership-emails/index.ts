import { sendAllDue } from '../_shared/emails.ts';
import { tidyApple } from '../_shared/revenuecat.ts';
import {
    appleDatabase,
    appleStore,
    database,
    emails,
    live,
    stripe,
    supabase,
} from '../_shared/setup.ts';

declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };

// Sends the reminders that are due (docs/payments.md), and tidies up after Apple's memberships,
// here as it's what's run regularly (docs/iphone-payments.md). The database asks for it every six hours
// (supabase/migrations/), with a key only it and this know.
Deno.serve(async (request) => {
    const { data: known, error } = await supabase.rpc('is_membership_emails_key', {
        given: request.headers.get('x-membership-emails-key') ?? '',
    });
    if (error || known !== true) {
        return new Response('Not allowed', { status: 401 });
    }
    const untidied = await tidyApple(appleStore, appleDatabase).catch((problem: unknown) => {
        // The emails still go
        console.error("Apple's memberships weren't tidied", problem);
        return 1;
    });
    const unsent = emails ? await sendAllDue(stripe, emails, database, live) : 0;
    const failed = untidied + unsent;
    return failed ? new Response(`${failed} failed`, { status: 500 }) : new Response('ok');
});
