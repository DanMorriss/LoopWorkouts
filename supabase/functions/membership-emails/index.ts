import { sendAllDue } from '../_shared/emails.ts';
import { database, emails, live, stripe, supabase } from '../_shared/setup.ts';

declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };

// Sends the reminders that are due (docs/payments.md). The database asks for it every six hours
// (supabase/migrations/), with a key only it and this know.
Deno.serve(async (request) => {
    const { data: known, error } = await supabase.rpc('is_membership_emails_key', {
        given: request.headers.get('x-membership-emails-key') ?? '',
    });
    if (error || known !== true) {
        return new Response('Not allowed', { status: 401 });
    }
    if (!emails) {
        return new Response("RESEND_API_KEY isn't set");
    }
    const failed = await sendAllDue(stripe, emails, database, live);
    return failed ? new Response(`${failed} failed`, { status: 500 }) : new Response('ok');
});
