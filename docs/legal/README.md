# Terms and privacy notice for paying: notes for the solicitor

Drafts for the day Loop Workouts starts charging: the [terms](terms.md) and the [privacy notice](privacy.md). Written by Claude for Dan on 2026-12-28, from what's built and from reading the law's and the companies' own pages. **It isn't legal advice, and neither is in use.** Those in use are in `src/app/legal/`, for the free beta.

## The business, in short

- Dan Morriss, a sole trader in the UK, registered with the ICO.
- A workout app, on the web and for iPhone. An account needs an email address, and can be made from age 13.
- One membership: £2.99 a month or £24.99 a year, tax included, with a 7-day free trial and the card given first. It renews until it's cancelled.
- On the website, Stripe takes the payment through Managed Payments, and appears to the customer as Onelink. In the iPhone app, Apple does.
- The website's side is built, and closed to everyone but testers. The iPhone app's side is built and off, and hasn't been tried with Apple yet.
- What we send and say, and when, is in [payments](../payments.md).

## What's different from today's

**Terms:** joining, prices, the trial, renewing, reminders, cancelling, refunds, failed payments, price changes, codes, faults and complaints are new. "As it is", "may stop at any time" and "not liable for lost data" are gone, as they can't stand against someone who pays (Consumer Rights Act 2015, sections 47 and 62).

**Privacy notice:** Stripe, RevenueCat, the membership emails, records for tax and the right to object are new. Backups change, as Supabase's paid plan keeps them for 7 days.

## Decided (Dan, 2026-12-28)

1. **The business address:** one Dan already has. It goes in the terms, the privacy notice and Supabase's `BUSINESS_ADDRESS`, and everyone can see it.
2. **Refunds:** all of the payment back in each 14 days. For a trial's first payment and yearly renewals, the law would let us keep a share for the days used (regulation 20).
3. **Notice:** 30 days before a price or an important term changes, or the app closes. Unused time is refunded if it closes, or if a change leaves someone worse off.
4. **Answering a complaint:** within 10 working days.
5. **Under 18s:** only adults can pay, and a parent or guardian can pay for someone aged 13 to 17.

## Questions for the solicitor

**Who's responsible**

1. Stripe's [terms](https://stripe.com/legal/managed-payments) (28 September 2026) call it the "merchant of record" but not the "seller of record" (2.1), and leave the product, refunds and disputes with us (3.3, 8, 9). So we've taken Dan to be the trader who owes the duties on subscriptions. Is that right, and is "you buy the membership from us, and the payment is taken by Stripe" the right way to put it?
2. [Onelink's terms](https://onelink.com/terms) give UK consumers 14 days to cancel, and Stripe may refund within 60 days whatever our terms say. Does ours sit properly beside that?
3. Through the App Store, who owes the reminders and notices: Apple or us? Apple's terms say it isn't a party to the sale. The app sends none of its own, and before paying says only that Apple gives refunds, not the 14 days.

**Subscriptions** (Digital Markets, Competition and Consumers Act 2024, and S.I. 2026/1275)

4. Do the join page, Stripe's page and the email on joining give everything Schedule 23 asks for, in the right place? The address is only in the email. Is the address Dan has chosen the right one to give, if the work is done somewhere else?
5. Are the reminders' days reasonable, above all 5 and 3 days before in a 7-day trial? Does a yearly member's first payment need two?
6. Do the emails say enough? Their words are in `supabase/functions/_shared/email-words.ts`.
7. May the emails kept as proof go when the account's deleted, as the app does now? The trader has to be able to show a notice was given (section 272), and a claim can come later.
8. Someone deleting their account loses the time left, and with it the 14 days to change their mind unless they email. Is that fair as drafted?

**The terms**

9. Are the limits on what we're responsible for fair and binding, given people are exercising?
10. Beta users have had the app free. What notice should they have before it's charged for?
11. Can these be the iPhone app's terms too, or should it keep Apple's standard licence beside them?
12. We haven't dealt with other countries' rules. Is it safe to sell to them from day one, or should it start with the UK?

**Privacy**

13. Are the lawful bases right, and are Stripe and Apple controllers of their own?
14. RevenueCat keeps its data in the US. Are its contract and transfer terms enough? We haven't read those.
15. The ICO's Children's Code, as 13 to 17-year-olds can make an account, and whether a DPIA is needed for health data. Both were open before.
16. After an account's deleted, Stripe still has the customer's name, email and payments. Is what the notice says of that enough?

## What we haven't read

The regulations on returns (12 to 18), Onelink's UK privacy section, Stripe's data processing agreement, and RevenueCat's. Part of Apple's review guidelines came to us only in summary.

## Before they're used

- [ ] The solicitor's changes made, the square brackets filled in, and NEW and CHANGED taken out of the privacy notice.
- [ ] What the drafts say of the iPhone app checked against what's built.
- [ ] Supabase on Pro, as the notice says 7 days of backups.
- [ ] Both put into `src/app/legal/`, with the dates in `notice-date.ts` changed.
- [ ] The page to join: a link to Onelink's terms, which Stripe asks for, that you're 18 or older, and the same words as the terms for who sells it.
- [ ] The email on joining: the same words for who sells it.
- [ ] Beta users told, as today's terms promise: by email with an account, in the app without one.
- [ ] A way to tell people of a later change in the app. There's none yet.
