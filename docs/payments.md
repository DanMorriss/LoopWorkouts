# Payments on the website

How paying works, how to set it up, and what has to be true before it's opened to anyone. What people see is in [membership](features/membership.md) (MEM-3, MEM-4); why it's built this way, and the prices, are in [charging](charging.md).

**Now:** built, and closed. Nobody is shown a price or can pay until `SALES` is set below, and then only the testers listed, with made-up cards.

## How it works

1. Membership asks the `billing` function (`supabase/functions/billing`) what there is to join on. The prices come from Stripe, so the page can't show one and charge another.
2. **Start free, then pay £24.99 a year** has `billing` make a Stripe checkout for the account, and goes to it. Stripe takes the payment as the merchant of record (Managed Payments): the card, tax and fraud. Refunds and disputes still come out of our money.
3. Stripe tells the `stripe-webhook` function each time a subscription changes. That checks Stripe's signature, then asks Stripe what the subscription is now and keeps the answer. So messages can come twice, late or out of order. If one can't be kept, Stripe sends it again.
4. Coming back from paying, the page has `billing` ask Stripe itself, rather than wait for the message.

The tables and rules are in `supabase/migrations/20261228170000_web_payments.sql`. Only the functions can write a paid membership.

## The emails

Sent by Resend, as the sign-in emails are, from membership@mail.loopworkouts.com. Replies go to dan@loopworkouts.com. `due-emails.ts` works out which a subscription should have had by now, `email-words.ts` writes them and `emails.ts` sends them, all in `supabase/functions/_shared/`.

| Email                    | When                                                                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| What you've agreed to    | On joining                                                                                                                                            |
| A payment's coming       | Before the first payment: 3 days for monthly, 5 and 3 for yearly. Then 7 days before every sixth monthly payment, and 28 and 7 before each yearly one |
| You can change your mind | When the first payment after a trial is due, and each yearly one. By itself, as the law asks                                                          |
| You've cancelled         | On cancelling, and again if it's kept and then cancelled again                                                                                        |
| You've kept it           | On keeping it after cancelling, as the last email said there'd be no more payments. The law doesn't ask for this one                                  |

- Joining, a payment, cancelling and keeping it send theirs when Stripe says so. For the reminders, the database asks the `membership-emails` function every six hours, which also sends any that failed. (It tidies up after [Apple's memberships](iphone-payments.md) too.)
- Each is kept in `membership_emails` with what it said, so it's sent once and can be shown to have been. They're deleted with the account.
- The days for reminders are also said before joining, as the law asks, so change `REMINDER_DAYS` and `plan-terms.ts` together.
- In the sandbox, subjects start with **[Test]**.
- Without `RESEND_API_KEY` none are sent, and without that and `BUSINESS_ADDRESS`, `SALES=open` opens to nobody.

**Tests:** `npm run test:functions` (the server side, with stand-ins for Stripe and the database), the unit tests, and REG-ACC-09.

## Trying it in Stripe's sandbox

The product and both prices are already in the sandbox, found by their lookup keys, `membership_monthly` and `membership_yearly`. No real money moves. Dan runs these, from the repository.

1. Apply the migration: `npx supabase db push --remote`.
2. In Stripe's sandbox, **Developers → API keys**, copy the secret key (`sk_test_…`). In Supabase, **Edge Functions → Secrets**, add it as `STRIPE_SECRET_KEY`. Keys go only there: never in the app, the repository or a chat.
3. In Stripe, **Developers → Webhooks**, add an endpoint at `https://cpgacyzlfyskifzhkotu.supabase.co/functions/v1/stripe-webhook`, with **snapshot** events: `checkout.session.completed`, and `customer.subscription.` `created`, `updated`, `deleted`, `paused` and `resumed`. Add its signing secret (`whsec_…`) in Supabase as `STRIPE_WEBHOOK_SECRET`.
4. In Supabase, add `SALES` as `testers`, and `TESTERS` as the email you sign in to Loop Workouts with (more than one with commas between).
5. In Resend, **API Keys**, make one with **Sending access**, for mail.loopworkouts.com only. In Supabase, add it as `RESEND_API_KEY`, and the business's address as `BUSINESS_ADDRESS`.
6. Deploy: `npx supabase functions deploy billing stripe-webhook membership-emails --use-api`.
7. In Stripe, **Settings → Billing → Customer portal**, turn off pausing and save, or **Card and receipts** can't open.
8. Sign in at loopworkouts.com and open `/account/membership`. Pay with the card 4242 4242 4242 4242, any later date and any three digits.

| Secret                  | What it is                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `STRIPE_SECRET_KEY`     | The sandbox's, or the live one                                                             |
| `STRIPE_WEBHOOK_SECRET` | The endpoint's signing secret, from the same one of the two                                |
| `SALES`                 | Not set: closed. `testers`: those in `TESTERS`. `open`: everyone, and only with a live key |
| `TESTERS`               | Emails, with commas between them                                                           |
| `RESEND_API_KEY`        | For sending the emails, and nothing else                                                   |
| `BUSINESS_ADDRESS`      | Goes in the email on joining, as the law asks. Everyone who joins sees it                  |

**Tried in the sandbox (2026-12-28):** joining, cancelling on Stripe's page and in Membership, and keeping it after all. Stripe takes a customer made with only an email. The emails on joining, cancelling and keeping it arrive. Joining on Monthly works too, and its email has the business's address (2026-12-30). **Being tried:** the reminders, the one about changing your mind, and a trial ending in a payment, from a yearly and a monthly trial left to end on 4 and 6 January 2027.

To close it again, remove `SALES`. People who've joined can still cancel.

## The law, from 1 January 2027

The subscription rules in the [Digital Markets, Competition and Consumers Act 2024](https://www.legislation.gov.uk/ukpga/2024/13/part/4/chapter/2) start then ([commencement](https://www.legislation.gov.uk/uksi/2026/1365), [regulations](https://www.legislation.gov.uk/uksi/2026/1275)), for subscriptions taken out from that day. This is our reading, not legal advice.

| What's needed                                                                                                                                       | Where it stands                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| The price, how often, the first payment's date, the least to pay and how to cancel, together, before joining                                        | Done: `plan-terms.ts`                                           |
| A last step that says it means paying                                                                                                               | Done on our button. Stripe's own page can't be reworded         |
| Cancelling online, easily, at any time                                                                                                              | Done                                                            |
| 14 days to change your mind, from joining, and again from the first payment after a trial and each yearly renewal                                   | Said before joining. Refunds are made by hand, in Stripe        |
| When reminders will come, said before joining (Schedule 23, paragraph 10)                                                                           | Done: `plan-terms.ts`                                           |
| The full details in writing, on joining (section 257)                                                                                               | Done: the email on joining                                      |
| A reminder before the trial's first payment, then before the last payment in each six months, and two before each yearly one (sections 258 and 259) | Done. The law sets no number of days, only that it's reasonable |
| An email when each new 14 days begin, with nothing else in it (section 266)                                                                         | Done                                                            |
| An email within 24 hours of cancelling online (section 261)                                                                                         | Done                                                            |

If a reminder is missed, the customer can cancel and may be owed what they've paid since (section 263, regulation 26).

**Whose duties they are:** ours, as far as we can tell. Stripe's terms call it the merchant of record but not the seller of record, and leave refunds and the product with us. So we send every email, and Stripe may send some too. The questions for the solicitor are with the [draft terms and privacy notice](legal/README.md).

## Before opening it to everyone

- [ ] Stripe has verified the live account, and allows it Managed Payments.
- [ ] Each email has arrived in the sandbox and been read. The first payment's can be seen by leaving a trial to end.
- [ ] `BUSINESS_ADDRESS` is one that can be given to customers.
- [ ] The [draft terms and privacy notice](legal/README.md) are in use, with the solicitor's changes. The privacy notice says Resend sends the membership emails, and that they're kept, and names Stripe: it's given the account's email address and id, and takes the card and address itself. The terms cover paying, renewing, cancelling and refunds. Both reviewed.
- [ ] The product, both prices (tax included, same lookup keys) and the webhook made again in live mode, the customer portal's settings saved there, and both Stripe secrets changed together.
- [ ] Supabase is on Pro, for its backups.
- [ ] One real payment made, cancelled and refunded.
- [ ] `SALES` set to `open`.
