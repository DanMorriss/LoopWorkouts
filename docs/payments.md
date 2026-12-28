# Payments on the website

How paying works, how to set it up, and what has to be true before it's opened to anyone. What people see is in [membership](features/membership.md) (MEM-3, MEM-4); why it's built this way, and the prices, are in [charging](charging.md).

**Now:** built, and closed. Nobody is shown a price or can pay until `SALES` is set below, and then only the testers listed, with made-up cards.

## How it works

1. Membership asks the `billing` function (`supabase/functions/billing`) what there is to join on. The prices come from Stripe, so the page can't show one and charge another.
2. **Start free, then pay £24.99 a year** has `billing` make a Stripe checkout for the account, and goes to it. Stripe is the seller (Managed Payments): it takes the card, tax, fraud and disputes.
3. Stripe tells the `stripe-webhook` function each time a subscription changes. That checks Stripe's signature, then asks Stripe what the subscription is now and keeps the answer. So messages can come twice, late or out of order. If one can't be kept, Stripe sends it again.
4. Coming back from paying, the page has `billing` ask Stripe itself, rather than wait for the message.

The tables and rules are in `supabase/migrations/20261228170000_web_payments.sql`. Only the two functions can write a paid membership.

**Tests:** `npm run test:functions` (the server side, with stand-ins for Stripe and the database), the unit tests, and REG-ACC-09.

## Trying it in Stripe's sandbox

The product and both prices are already in the sandbox, found by their lookup keys, `membership_monthly` and `membership_yearly`. No real money moves. Dan runs these, from the repository.

1. Apply the migration: `npx supabase db push --linked`.
2. In Stripe's sandbox, **Developers → API keys**, copy the secret key (`sk_test_…`). In Supabase, **Edge Functions → Secrets**, add it as `STRIPE_SECRET_KEY`. Keys go only there: never in the app, the repository or a chat.
3. In Stripe, **Developers → Webhooks**, add an endpoint at `https://cpgacyzlfyskifzhkotu.supabase.co/functions/v1/stripe-webhook`, with **snapshot** events: `checkout.session.completed`, and `customer.subscription.` `created`, `updated`, `deleted`, `paused` and `resumed`. Add its signing secret (`whsec_…`) in Supabase as `STRIPE_WEBHOOK_SECRET`.
4. In Supabase, add `SALES` as `testers`, and `TESTERS` as the email you sign in to Loop Workouts with (more than one with commas between).
5. Deploy: `npx supabase functions deploy billing stripe-webhook`.
6. In Stripe, **Settings → Billing → Customer portal**, save the settings once, or **Card and receipts** can't open.
7. Sign in at loopworkouts.com and open `/account/membership`. Pay with the card 4242 4242 4242 4242, any later date and any three digits.

| Secret                  | What it is                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`     | The sandbox's, or the live one                                                                                |
| `STRIPE_WEBHOOK_SECRET` | The endpoint's signing secret, from the same one of the two                                                   |
| `SALES`                 | Not set: closed. `testers`: those in `TESTERS`. `open`: everyone, and only with a live key                    |
| `TESTERS`               | Emails, with commas between them                                                                              |

**Not tried yet (2026-12-28):** none of this has run against Stripe itself, only stand-ins. Look out for whether Stripe takes a customer made with only an email (its docs say Managed Payments needs a name and address, which its page asks for); that cancelling, and keeping it after all, work from Membership; that **Card and receipts** opens; and which emails arrive.

To close it again, remove `SALES`. People who've joined can still cancel.

## The law, from 1 January 2027

The subscription rules in the [Digital Markets, Competition and Consumers Act 2024](https://www.legislation.gov.uk/ukpga/2024/13/part/4/chapter/2) start then ([commencement](https://www.legislation.gov.uk/uksi/2026/1365), [regulations](https://www.legislation.gov.uk/uksi/2026/1275)), for subscriptions taken out from that day. This is our reading, not legal advice.

| What's needed                                                                             | Where it stands                                                            |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| The price, how often, the first payment's date, the least to pay and how to cancel, together, before joining | Done: `plan-terms.ts`                                    |
| A last step that says it means paying                                                     | Done on our button. Stripe's own page can't be reworded                    |
| Cancelling online, easily, at any time                                                    | Done                                                                       |
| 14 days to change your mind, from joining, and again from the first payment after a trial and each yearly renewal | Said before joining. Refunds are made by hand, in Stripe |
| An email before the trial's first payment                                                 | **Not built.** Stripe sends one only for trials longer than 7 days          |
| Emails before renewals                                                                    | **Partly.** Stripe emails UK customers before each 6 and 12 months; **check** its wording is enough |
| An email saying a new cooling-off period has begun, and one when it's cancelled           | **Not built. Check** what Stripe sends                                     |

**Ask the solicitor** which of these are Stripe's to do, as the seller, and which are ours.

## Before opening it to everyone

- [ ] Stripe has verified the live account, and allows it Managed Payments.
- [ ] The emails above are built, or known to be Stripe's to send.
- [ ] The privacy notice names Stripe: it's given the account's email address and id, and takes the card and address itself. The terms cover paying, renewing, cancelling and refunds. Both reviewed.
- [ ] The product, both prices (tax included, same lookup keys) and the webhook made again in live mode, the customer portal's settings saved there, and both Stripe secrets changed together.
- [ ] Supabase is on Pro, for its backups.
- [ ] One real payment made, cancelled and refunded.
- [ ] `SALES` set to `open`.
