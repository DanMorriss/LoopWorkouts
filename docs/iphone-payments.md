# Paying in the iPhone app

How paying in the app works, and how to set it up. What's decided, and why RevenueCat, is in [charging](charging.md); the website's side is in [payments](payments.md).

**Now:** built (2026-12-28), and on in any build of the iPhone app since RevenueCat's public key went into `src/app/shared/native/app-store.ts` (2026-12-29, step 9). The server is live, webhook included (steps 10 to 13). It's being tried in TestFlight, from build 12.2: what's worked and what's left is in the checklist at the end.

## What people see

- **Membership,** in the iPhone app, shows both prices from the App Store, the 7 days free if the person hasn't had them, what's paid and when, and links to the Terms and the Privacy notice, as Apple asks. The button opens Apple's own sheet.
- **No account needed to pay.** The membership works on that iPhone at once. Signing in keeps it with the account, so the website has it too.
- **Restore purchases** is on the same page, as Apple asks.
- **Subscribed already,** though the app doesn't know it (signed out, or a new iPhone): it asks Apple first, and offers restoring or signing in rather than the plans.
- **Cancelling** opens Apple's own sheet of subscriptions over the app (its page on the web, or if the sheet can't be opened). Only the person can cancel there, not us.
- **Already a member,** from the website or a code: the page says so and sells nothing, so nobody pays twice. Someone paying Apple is offered nothing on the website either.
- **Never mentioned in the app:** codes, or paying on the website (guideline 3.1.1).

## How it works

1. The app asks RevenueCat for the prices, and has it make the purchase. RevenueCat checks Apple's receipt.
2. The app counts someone as a member if **either** RevenueCat on the phone **or** our own server says so. The phone remembers it, so it works with no signal.
3. Before showing the plans, the app asks Apple itself, on the iPhone, whether there's a subscription running. RevenueCat wouldn't know, as it goes by its own ids. It only looks: restoring is left to the person, as it moves the membership.
4. RevenueCat knows someone by a random id until they sign in, then by their account's id. The app only starts it on an iPhone that's opened Membership, or, once the lock on starting a workout is on, where someone not known to be a member has pressed Start. So it isn't told of everyone who uses the app, and with the lock off, only of those who've opened Membership.
5. RevenueCat tells a new function, `revenuecat-webhook`, when anything changes. As with Stripe, that only says something has: the function asks RevenueCat what's true now and keeps the answer in `memberships`, with `apple` as where it came from.
6. RevenueCat **doesn't** say when signing in joins what a guest bought to an account. So, signed in with a membership from Apple, the app has `billing` ask RevenueCat (its `apple` action), once for each time it's paid for.
7. Every six hours, `membership-emails` also asks about any that should have renewed but haven't been heard of, and has RevenueCat delete accounts deleted here.

The app's side is `app-store.ts` (RevenueCat's plugin, and the app's own `SubscriptionsSheet.swift`, as RevenueCat's has no way to open Apple's sheet or ask that), `AppStoreService` and `AppStoreJoinComponent`; the server's is `supabase/functions/_shared/revenuecat.ts` and `supabase/migrations/20261229090000_apple_memberships.sql`, which was tried on Postgres with two accounts.

## What it does when

- **Signing in after paying.** RevenueCat doesn't always join the random id to an account that's been used on another phone. So after signing in, the app checks the membership came along, and brings it if not, with no sign-in from Apple.
- **Starting a workout on a new or cleared iPhone,** with the lock on. Before saying a membership's needed, the app asks RevenueCat what this person has now, then Apple whether the iPhone's Apple Account has one (`AppStoreService.check()`). Theirs starts the workout. One that RevenueCat doesn't link to them, as for a guest on a new iPhone, is said to be there, to restore or sign in to on Membership: it isn't restored by itself. If either can't be asked, it says it couldn't be checked.
- **Two accounts on one iPhone.** One Apple purchase belongs to one account at a time. Restoring it on another moves it there (RevenueCat's default).
- **Deleting an account.** It's refused while one from the website renews. With Apple's, which we can't cancel, it says Apple goes on charging, links to where to cancel, and lets them carry on. RevenueCat's copy is deleted within about six hours.
- **Pretend purchases.** TestFlight and App Review pay with pretend money. Those are kept apart (`live` false), so they can't give a real membership on the website.
- **Two trials.** Someone could have 7 days on the website, then 7 from Apple. Apple decides its own, so we allow it.
- **Paying twice.** Someone who pays Apple as a guest, then signs in to an account that's paying on the website, is told so, with both shown.
- **The emails.** Ours are for the website only. Whether Apple's are enough is a question for the solicitor.

## Setting it up (Dan)

Bank, tax and identity details, and keys, go only where these say: never in the repository or a chat.

**Start now, as others wait on them**

1. **App Store Connect → Business → Agreements:** accept the **Paid Apps Agreement**, then add the bank account and tax forms. Only the Account Holder can. The bank account's name must match exactly. The tax forms can't be changed once sent, so check them first. Apple doesn't say how long it takes.
2. **The [Small Business Program](https://developer.apple.com/app-store/small-business-program/):** join once the agreement's accepted, for 15% rather than 30%. The lower rate starts about 15 days after the end of the month it's approved in, so join well before launch.
3. **EU trader status**, in App Store Connect's Business section. Selling in the EU, Apple shows an address or PO box, a phone number and an email on the app's page there. Use ones you're happy for everyone to see.

**The subscriptions,** in App Store Connect → the app → Subscriptions

4. Make one group, **Membership**, with two in it. The product ids can't be changed or used again:

| Name    | Product id           | Length  | Price (UK) | Introductory offer |
| ------- | -------------------- | ------- | ---------- | ------------------ |
| Monthly | `membership_monthly` | 1 month | £2.99      | Free, 1 week       |
| Yearly  | `membership_yearly`  | 1 year  | £24.99     | Free, 1 week       |

5. **Users and Access → Integrations → In-App Purchase:** make a key. It downloads only once. It's a different key from the one TestFlight uses.

**RevenueCat**

6. Open an account at [revenuecat.com](https://www.revenuecat.com) with dan@loopworkouts.com. It's free up to $2,500 of sales a month, then 1%. Webhooks are on its Pro plan, which looks to be the one that's free to start: check as you sign up.
7. Make a project, **Loop Workouts**, and add an App Store app with the bundle id `com.loopworkouts.app`. Upload the key from step 5 there.
8. Bring in both products. Make an entitlement, `membership`, with both in it, and an offering with a monthly and a yearly package.
9. The app's **public** key, which starts `appl_`, goes in `REVENUECAT_IPHONE_KEY` in `app-store.ts`. It's in the app for anyone to see, so it's safe to give to Claude. Any build after that sells. **Done** (2026-12-29); RevenueCat gives back both products, the entitlement and the offering.

**The server,** before the first build that sells. Steps 10 to 13 are **done** (2026-12-30).

10. Apply the migration: `npx supabase db push --remote`.
11. In RevenueCat, make a **secret** API key (v1). In Supabase, **Edge Functions → Secrets**, add it as `REVENUECAT_SECRET_KEY`. Make up a long password, and add it as `REVENUECAT_WEBHOOK_PASSWORD`. Neither goes in the app, the repository or a chat.
12. Deploy: `npx supabase functions deploy revenuecat-webhook membership-emails billing --use-api`.
13. In RevenueCat, **Integrations → Webhooks**, add `https://cpgacyzlfyskifzhkotu.supabase.co/functions/v1/revenuecat-webhook`, for sandbox and production, with the same password as its authorization header.
14. In RevenueCat's project settings, leave restoring as **Transfer to new App User ID**, the default.

**App Store Connect's privacy answers** have to say it collects purchases and a user id, linked to the person, for the app to work and for analytics, as RevenueCat asks. It also suggests coarse location, from the country of the connection: check that against Apple's own wording.

## Trying it

In TestFlight nobody's charged, and a membership renews each day, up to 6 times. RevenueCat's own test shop doesn't work there. A pretend membership shows on that iPhone and not on the website, on purpose.

- [ ] Both prices and the trial show, and match App Store Connect. _Both show in the app since 2026-12-30. Yearly's was missing the day its offer was made, most likely as a new offer can take a day to reach TestFlight. Still to try: Apple's sheet giving the free week, with an Apple Account that isn't subscribed already, as one that is sees only the price and its next renewal._
- [x] Pay as a guest; close the app, turn on Airplane mode and open it: still a member.
- [ ] While paying, it says it's confirming with Apple.
- [ ] Sign in: it comes along (worked in 12.2). In Supabase, `memberships` has it, with `source` apple and `live` false (it didn't in 12.2, as the server wasn't told; fixed since).
- [x] Sign out: it's gone from the iPhone. **Restore purchases** brings it back.
- [ ] Subscribed, then signed out, Membership says you already have one, with no plans; **Restore purchases** brings it back, and so does signing in to its account. _Built 2026-12-30; its Swift is first compiled by the PR's iPhone build._
- [x] Cancel from **Manage with Apple**: Membership says so once the sheet's closed, and RevenueCat hears of it (2026-12-30).
- [ ] Delete an account that has one: the warning shows, and RevenueCat no longer has it six hours later.
- [ ] RevenueCat's API gives pretend purchases with `is_sandbox` true. Its docs don't say so outright, and the server counts on it.
- [ ] With the lock on, on a new or cleared iPhone that's never opened Membership: subscribed as a guest, Start says you already have one, and after **Restore purchases** it starts; subscribed and signed in, it starts; in Airplane mode, signed out, it says it couldn't be checked. _Built 2027-01-01, and tried only in tests._

The lock on starting a workout is built, and stays off until launch day ([membership](features/membership.md)). **Before it's turned on,** the privacy notice's draft (`legal/privacy.md`) has to change: it says RevenueCat is "only used once you've opened Membership in the app", and from then pressing Start without a membership asks it too. Apple wants the first subscriptions sent for review with a new version of the app, so that's when they go.
