# Charging for Loop Workouts

How the app goes from a free beta to a paid membership: what's decided, how it fits together, and the order to build it in. Rules and fees were looked up on 2026-12-28; those marked **check** weren't confirmed at the source.

## Decided (Dan, 2026-12-28)

- **Charging starts the day the iPhone app is in the App Store.** The free beta ends that day, on the web too.
- **One membership, everywhere.** Pay on the website or in the App Store, sign in, and it works on both.
- **£2.99 a month or £24.99 a year,** each with a **7-day free trial**. The year is about 30% cheaper than 12 months.
- **loopworkouts.com becomes a sales page,** with the app behind it.
- **Free memberships** for three groups:

| Who                      | What they get       | How                                                |
| ------------------------ | ------------------- | -------------------------------------------------- |
| Friends and family       | Free for good       | A single-use code each                             |
| Creators and reviewers   | A free year         | A single-use code each, labelled with who it's for |
| Beta users who signed in | The first year free | Added to their account on launch day, with no code |

## How it fits together

**Supabase holds the answer.** Each account has a membership: where it came from (the web, Apple, a code or the beta) and when it ends. The app asks one question, "is this account a member?", whoever took the money.

**Codes are entered on the website, not in the iPhone app.** Apple's guideline 3.1.1 stops an app unlocking features with its own codes. So the website takes the code, puts the membership on the account, and the iPhone app sees it on signing in, as it does a membership bought on the web. Apple allows those as long as the app sells the membership too (3.1.3(b)). The app mustn't mention codes, or link to paying on the website outside the US.

**Apple's own offer codes** are the fallback if App Review objects. They work only on Apple devices and come in batches of 500 or more, or as one shared code. They can be set not to renew at full price.

**The iPhone app sells it without an account.** Apple wants apps usable without a login where they can be (5.1.1(v)). Someone who pays there can train straight away, and signs in only to use it on the web too.

**It has to work offline.** The app remembers the membership and its end date, and gives a few days' grace, so nobody is locked out in a garage with no signal.

**Nobody loses their data.** When a membership ends, the history can still be seen and exported. Only starting workouts needs a membership.

## Who takes the money

|                      | Website                               | iPhone app                         |
| -------------------- | ------------------------------------- | ---------------------------------- |
| Provider             | Stripe, with Managed Payments         | Apple, through RevenueCat          |
| Fee                  | About 5% + 20p (**check** at sign-up) | 15%, on the Small Business Program |
| You keep from £2.99  | About £2.14                           | About £2.12                        |
| You keep from £24.99 | About £19.38                          | About £17.70                       |

These are for a UK buyer, after 20% VAT, which both take off and pay for you.

- **Why Managed Payments:** Stripe becomes the seller, and works out and pays the sales tax in each country. Without it, selling to the EU from the UK means dealing with EU VAT yourself. **Check** it's open to UK sole traders. If it isn't, Paddle does the same for 5% + 50¢, which takes a bigger bite of £2.99.
- **Why RevenueCat:** it handles Apple's receipts, renewals and refunds, and later Google's, and tells Supabase when something changes. It's free up to $2,500 of sales a month.
- Neither is set up yet, and each is a new company handling people's data, so both go in the privacy notice.

## The law on subscriptions

New UK rules on subscriptions (the Digital Markets, Competition and Consumers Act) are reported to start on **1 January 2027**, for anyone who subscribes from then on. They cover what's said before paying, reminders before renewals, cooling-off periods and cancelling easily. **Check** the final rules on legislation.gov.uk before building the checkout, and have the new terms looked over by a solicitor.

Whatever the detail turns out to be, build these in:

- The price, the trial's length, the date of the first payment and how to cancel, all beside the button.
- An email before the trial ends and before each year renews.
- Cancelling online, in as few steps as subscribing.

## What to build, in order

Each is its own PR. Nothing is locked until the last.

1. **Memberships and codes.** Done (2026-12-28): [membership](features/membership.md). The tables in Supabase, a page on the website to redeem a code, and a way for Dan to make codes and see which are used.
2. **The sales page** at loopworkouts.com. Done (2026-12-28): [sales page](features/sales-page.md). People already using the app, and the installed app, still open on Today. It's built ahead as plain HTML, so it's quick and search engines can read it. Until launch it offers the beta; prices and the trial go on at launch.
3. **Paying on the website:** Stripe's checkout, membership updated by its webhook, and managing or cancelling from You.
4. **Paying in the iPhone app:** RevenueCat, a page showing both prices, Restore purchases, and the trial set up in App Store Connect.
5. **Launch day:** the lock on starting a workout, the beta users' free year, the new terms and privacy notice, and every "Free while in beta" changed.

Google Play follows once the Android app has been tried on a phone.

## What only Dan can do

- **App Store Connect:** accept the Paid Apps agreement, add bank and tax details, and join the Small Business Program (15% rather than 30%).
- **Open the accounts:** Stripe and RevenueCat.
- **Supabase Pro** ($25 a month) before taking money: the free plan keeps no backups and pauses after a week unused.
- **Tell beta users** well before launch day. The terms promise notice of an important change. Signed-in users get an email; guests only see it in the app, and need to sign in before launch day to get the free year.
- **Decide when to announce the beta users' free year.** Until then it stays out of the app and the posts.
