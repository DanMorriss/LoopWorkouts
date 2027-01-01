# Membership

An account's membership, and the codes that give one free. Nothing in the app needs a membership yet: it's free for everyone while in beta. The lock on starting a workout is built, and off. Paying on the website is built but closed, open only to testers in Stripe's sandbox: [payments](../payments.md) says how it works and how to open it. Paying in the iPhone app is built, and on in builds since 2026-12-29, but untried with Apple: [paying in the iPhone app](../iphone-payments.md).

## Stories

- **MEM-1** As someone who's been sent a code, I want to use it, so I have Loop Workouts free.
- **MEM-2** As someone with a membership, I want to see how long it lasts.
- **MEM-3** As someone who wants to join, I want to see what I'd pay and when, then pay on the website.
- **MEM-4** As someone paying, I want to see when I'm next charged, change my card, and cancel.
- **MEM-5** As someone paying, I want an email before I'm charged and when I cancel, so nothing's a surprise.
- **MEM-6** As someone with the iPhone app, I want to join there with my Apple Account, without making an account first.
- **MEM-7** As someone whose membership has ended, or who hasn't one, I want to be told so when I start a workout, and keep everything I've made.

## Rules

- **A membership belongs to an account,** so it's the same on every device, and the code asks a guest to sign in first. Deleting the account deletes it.
- **A code** is 12 letters and digits, shown as `K7QM-2XVD-9RTA`. It can be typed with or without the dashes, with spaces, or in small letters. There's no I, L, O or U in one; an O typed is taken as 0, and an I or L as 1.
- **Each works once, for one account.** The same account sending it again (as when the answer never arrived) is told it worked, and gets nothing more.
- **It gives** a number of months free, or free for good. Months start when it's used, or when the account's membership ends if it has one, so two codes of a year give two years.
- **A code can have a date to use it by.** After it, it's turned down.
- **Free for good already,** the account is told it doesn't need the code, which is left unused.
- **Where:** `loopworkouts.com/redeem`, sent with the code, opens **Membership** (`/account/membership`). You has a **Membership** row only for an account with one, and for everyone in the iPhone app once it sells there.
- **Signing in from it** comes back to it, with Google and Apple too, rather than going to Today.
- **With no signal,** the app goes by the membership this device last heard of from the account. One that renews has 3 days' grace after the day it was due to; one that doesn't (cancelled, or from a code) ends on its day. It's looked up again each time the app opens, and on coming back to it after an hour or more, and the server's answer always wins. Signing out, Clear this device and signing in to another account forget it.
- **What Membership says with no signal:** the same as ever while the sign-in's good, or, once a renewal's day has gone by, "Your membership was due to be paid for on 4 January 2027. Connect to the internet to check that it was." A sign-in has to be renewed each hour, so after that the app can't check it: "You have a membership, last known to run until 4 January 2027.", with what to do, and nothing to buy.
- **What it says when a code's turned down,** under the box, which keeps the code and takes focus:

| Why                       | Message                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Nothing typed             | Enter the code you were sent.                                                                                        |
| Not 12 letters and digits | The code is 12 letters and digits, like K7QM-2XVD-9RTA.                                                              |
| No such code              | That code isn't right. Check it against the one you were sent.                                                       |
| Used by someone else      | That code has been used already. Each one works once.                                                                |
| Past its date             | That code has run out. Ask whoever sent it for a new one.                                                            |
| Paying already            | You're paying for a membership, so the code hasn't been used. Cancel first, and it adds to the time you've paid for. |
| Free for good already     | Your membership is free for good already, so the code hasn't been used. Someone else can have it.                    |
| No answer from the server | The code couldn't be checked. Check your connection and try again.                                                   |

### Paying

- **Who's offered it:** someone signed in on the website, with no membership, once it's open. Anyone else sees no price. With a free membership running there's nothing to join: it's offered once that ends.
- **Before paying,** the page says all of this together, just above the button: what's paid and on which day, how long it lasts, the least you can pay, how to cancel, when reminders come, and the 14 days to change your mind. The button says it means paying: **Start free, then pay £24.99 a year**.
- **The trial** is 7 days, once for each account. Joining again, the button is **Join and pay £24.99 a year** and the first payment is that day.
- **Paying** is on Stripe's page. Going back from it changes nothing; paying comes back to Membership, with focus on what it says now.
- **Cancelling** is on Membership, asks once, and stops the next payment. The membership lasts until the end of the trial or the time paid for, and until then **Keep my membership** undoes it.
- **Emails** go to the account's address: what was agreed to, on joining; a reminder before the first payment, every sixth monthly one and each yearly one (yearly ones have two); that a new 14 days to change your mind have begun; that it's cancelled; and that it's been kept after all. The law asks for all but the last, so there's no turning them off. When each goes is in [payments](../payments.md#the-emails).
- **What Membership says:**

| When                   | Message                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| In the trial           | Your free trial ends on 4 January 2027, when you'll be charged for the first time.                                             |
| Paid for               | Your membership renews on 4 January 2028.                                                                                      |
| A payment has failed   | Your last payment didn't go through. Check your card, and it'll be tried again.                                                |
| Cancelled              | Your membership is cancelled. You have it until 4 January 2027, and won't be charged again.                                    |
| Paid, but not here yet | You've joined, but your membership isn't showing yet. Give it a minute, then open this page again. You won't be charged twice. |

- **A code while paying** is turned down and left unused, as its free time would run alongside. Once cancelled, it adds to the time that's paid for.
- **Deleting the account** needs a membership from the website cancelled first, so nobody is charged for an account that's gone. Sign out or delete says so, with a link. One from Apple doesn't stop it, as only they can cancel that: the warning says Apple goes on charging, with a link to where to cancel.

### Paying in the iPhone app

- **Who's offered it:** anyone there with no membership, signed in or not. Someone signed in whose membership can't be checked, offline say, isn't, so nobody pays twice.
- **Has one already:** if this iPhone's Apple Account has a membership the app doesn't know of (after signing out, or on a new iPhone), no plans or prices are shown, as paying again would only change its plan. It says so, and offers signing in to the account it's kept with, or **Restore purchases**. It isn't restored by itself, as that would undo signing out and take it from the account it's kept with. If Apple can't be asked, the plans are shown.
- **Before paying,** the same page as the website's, with the App Store's own prices, and the trial only for someone who hasn't had it. It says to cancel in the iPhone's Settings at least a day before the next payment, and that Apple gives refunds. Links to the Terms and the Privacy notice are under the button.
- **Never said there:** codes, or paying on the website.
- **Restore purchases** finds one bought before with the same Apple Account.
- **With no account** it works on that iPhone, and Membership offers signing in to have it on other devices. Signing in takes it into the account; signing out leaves it there.
- **Once paying,** it says what the website's does, and **Manage with Apple** opens Apple's page to cancel, on the website too.
- **A code** is turned down while Apple's membership renews, as with the website's.

| When                                | Message                                                                                                                                                                          |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple's sheet is closed             | Nothing                                                                                                                                                                          |
| It needs a parent's yes             | Waiting for this to be approved. Your membership starts once it has been.                                                                                                        |
| It didn't work                      | The App Store couldn't finish that. Check your connection and try again. If you've been charged, press Restore purchases.                                                        |
| No prices                           | The App Store couldn't be reached. Check your connection and try again.                                                                                                          |
| It has one, signed out              | You already have a membership. This iPhone's Apple Account has one. If you kept it with a Loop Workouts account, sign in to that account. If not, restore it here.               |
| It has one, signed in               | You already have a membership. This iPhone's Apple Account has one, but it isn't kept with me@example.com. Restoring it moves it to this account, from any other it's kept with. |
| Nothing to restore                  | There's no membership on this Apple Account to restore.                                                                                                                          |
| Paying Apple and on the website too | You're paying Apple too. You only need one membership, so cancel one of them.                                                                                                    |

### Starting a workout (MEM-7)

Built on 2027-01-01, and **off**: until it's turned on, every workout starts as ever.

- **What needs one:** starting a workout, wherever Start is, and Create's Start workout. Everything else stays open: making, editing and planning workouts, the history, and exporting.
- **What doesn't:** carrying on with a workout already going, after a reload or from the bar; the stretches offered at the end of one; and the practice workout in Help's tours.
- **A member's** starts at once, going by what this device knows, so it works with no signal, for as long as a membership is remembered (see Rules).
- **Anyone else's** account is looked up again first, as they may have just joined: "Checking your membership…". It takes 8 seconds at most, and the workout starts by itself if it's found.
- **In the iPhone app,** with none found there, the App Store's side is looked up too, within the same 8 seconds, as someone who's paid through Apple may have a new iPhone: what RevenueCat has for them now, then whether this iPhone's Apple Account has a membership. Nothing's asked of it for a member, or before Start's pressed.
- **If Apple has one that isn't theirs here,** the dialog says "You already have a membership", and to restore it or sign in to the account it's kept with, with **See membership**. It isn't restored by itself (see Paying in the iPhone app).
- **With none,** a dialog says "You need a membership to start", and that their workouts, plan and history are still there to see, change and export, with **See membership**. Signed out, it says to sign in if they have one.
- **If it can't be checked,** the account or, in the iPhone app, RevenueCat or Apple, it says "Your membership couldn't be checked", with **Try again**.
- **In Create,** nothing's saved or lost: the dialog closes onto the workout as it was, with Save still there.
- **If the lock's own code can't load,** the workout starts: better that than locking a member out.

**To try it on one device,** on the website: in the browser's console, run `localStorage.setItem('members-only', 'on')` and reload. `localStorage.removeItem('members-only')` takes it off again. It can only turn the lock on, never off.

**To turn it on for everyone:** `MEMBERS_ONLY` in `src/app/shared/run/start-lock.service.ts`, as part of launch day, for the website and the iPhone app's build alike. Not before people can join: `SALES` has to be `open`, or there's no way in.

## Making codes

In Supabase, SQL Editor, signed in as the project's owner. No app or visitor can make or list them.

```sql
-- 5 codes for a free year each
select * from create_membership_codes(5, 'Creators, January', 12);

-- 1 code that's free for good
select * from create_membership_codes(1, 'Family', null);

-- 5 codes for a free year, to be used before 31 March 2027
select * from create_membership_codes(5, 'Creators, January', 12, '2027-03-31');
```

The label is to tell them apart later, up to 500 codes at a time. A code is kept after the account that used it is deleted, so prefer a label that isn't someone's full name.

Which have been used:

```sql
select label, code, months, redeemed_at from membership_codes order by created_at desc;
```

To cancel one that hasn't been used:

```sql
delete from membership_codes where code = 'K7QM2XVD9RTA' and redeemed_at is null;
```

## Before charging starts

- **Give back the beta.** Months from a code used during the beta run while everyone has the app free. On launch day, move each one's `ends_at` on by the time between its `starts_at` and that day.
- **Say what it is for now.** Membership still says "Loop Workouts is free for everyone while in beta", which has to go as the lock's turned on.

## Acceptance criteria

- Given a code for 12 months, when I use it signed in, then Membership says "Your membership is free until" the day 12 months on, with focus there, and You has a Membership row.
- Given I've used it, when someone else tries it, then they're told it's been used, and get nothing.
- Given two accounts send one code at the same moment, then only one gets it.
- Given I have a membership, when I open the app with no signal, even days later, then Membership still says I have it, and offers nothing to buy, until 3 days after it was due to renew.
- Given one that doesn't renew, when its day has gone by with no signal, then it's no longer counted.
- Given I sign out, or someone else signs in, then mine isn't remembered here.
- Given the lock's on and I've no membership, when I press Start, then I'm told I need one, and closing that leaves the page, and anything I was making, as it was.
- Given the lock's on and I'm a member, when I press Start, then the workout starts, with no signal too.
- Given the lock's on and I paid through Apple, when I press Start on a new iPhone, then the workout starts if it's known to be mine, and otherwise I'm told I already have a membership, and where to restore it or sign in.
- Given the lock's on and the App Store can't be asked, then the iPhone app says my membership couldn't be checked, not that I need one.
- Given the lock's off, then every workout starts at once.
- Given I'm signed out, when I open `/redeem` and continue with Google, then I come back to Membership, with the box for the code.
- Given the iPhone or Android app, then Membership has no box for a code and no mention of paying on the website, and shows a membership got there, which can be cancelled in the app.
- Given the iPhone app selling, when I pay as a guest, then Membership says when the trial ends, with focus there, and offers signing in.
- Given I paid as a guest, when I sign in, then the account has the membership, on the website too.
- Given I'm paying, when Apple's sheet closes, then the page says it's confirming with Apple until it knows.
- Given I'm paying Apple, when I press Manage with Apple in the iPhone app, then Apple's sheet opens over it, and once it's closed the page says what I did.
- Given I'm paying Apple, when I press Delete account, then I'm told Apple goes on charging, and can still delete it.
- Given I'm joining, when I swipe the plan sideways, or press Monthly or Yearly, then the other plan shows, and the button is for that one.
- Given Apple has no free offer on a plan, or I've had mine, then the iPhone app says nothing of free days on it.
- Given I pick Yearly, then the page says the day of the first payment and £24.99, and the button opens Stripe's page for that plan.
- Given I've paid, when I come back, then Membership says when the trial ends, with focus there.
- Given I cancel, then it says until when I have it, and I'm not charged again.
- Given a yearly trial, when it's 5 days from ending and again at 3, then I get an email with the day, £24.99 and how to cancel, unless I've cancelled.
- Given I cancel, keep it and cancel again, then I get an email each time, and only one for each. The one for keeping it says when I'm next charged and how much.
- Given I've had a membership before, when I join again, then there's no second trial.
- Given two tabs open on Stripe's page, then only the newer one can be paid on.
- Given a message to the webhook that Stripe didn't sign, then nothing changes.

## Platform notes

- **Web:** `MembershipComponent` (`src/app/account/membership/`) with `RedeemCodeComponent`; `MembershipService` (`src/app/account/membership.service.ts`), told of signing in and out by `AccountService`; and `returnAfterSignIn()` (`sign-in-return.ts`), which keeps where to come back to in sessionStorage. The server side is `supabase/migrations/20261228120000_memberships.sql`: the `memberships` and `membership_codes` tables, `my_membership()`, `redeem_membership_code()` and `create_membership_codes()`. An account can read its own memberships and write none; codes can't be read at all. A code has 60 random bits, so guessing isn't limited. The SQL was checked against Postgres 16 when it was written, with two accounts after one code at once.
- **Remembering it:** `remembered-membership.ts` keeps it in localStorage (`membership`, see [data](data.md)) with the account's id. `AccountService` forgets it on signing out, but not when Supabase only has no session for now, with the sign-in still saved here. It goes by the device's clock. On the iPhone, RevenueCat remembers one from Apple itself.
- **The lock:** every Start goes through `StartLock` (`src/app/shared/run/start-lock.service.ts`), by `injectStartWorkout()` or Create's `SetupSave`. `StartGateComponent` (`src/app/account/start-gate/`) finds out and says what's needed, loaded by `AppComponent` only with the lock on. `AccountService.checkToStart()` looks it up again, with `AppStoreService.check()` for the App Store's side. Like any lock in a web page, it's there for the honest: someone who changes the code in their own browser can get past it.
- **Paying:** `JoinComponent`, `PaidMembershipComponent` and `plan-terms.ts` (the words), with `BillingService` asking `supabase/functions/billing`. The server side is in [payments](../payments.md).
- **Native apps:** the iPhone app joins through Apple (`AppStoreService`, `AppStoreJoinComponent`, `AppleMembershipComponent`; see [paying in the iPhone app](../iphone-payments.md)). The Android app has no joining, and neither has a box for a code (`isNativeApp()`), as Apple's guideline 3.1.1 doesn't let an app unlock things with codes of its own. The membership is on the account, so signing in brings it.
