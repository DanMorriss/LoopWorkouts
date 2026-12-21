# Native apps

The iPhone and Android apps are this web app in a native shell, with [Capacitor](https://capacitorjs.com): one codebase for the web, iPhone and Android. Decided with Dan on 2026-12-07, in place of a separate SwiftUI app. The app's code, sync and tests are the same everywhere; what a phone does better than a browser comes from Capacitor's plugins, called from TypeScript. The Watch app waits: Apple only takes Watch apps written in Swift, so it would be a small Swift app beside the iPhone one, getting the workout from the phone.

## How it's built

- `capacitor.config.ts` names the app (`com.loopworkouts.app`, Loop Workouts) and where the built web app is (`dist/loop-workouts/browser`).
- `ios/` is the Xcode project (Swift Package Manager, no CocoaPods) and `android/` the Android Studio one, both made by `cap add` and kept in git. The web app copied into them isn't (their `.gitignore`s).
- `npm run native` builds the web app and copies it into both (`cap sync`). Then `npx cap open ios` (on a Mac, with Xcode) or `npx cap open android` (Android Studio) runs it on a phone or simulator. The Capacitor CLI needs Node 24, as `.nvmrc` says.
- `src/app/shared/native/` is where the web and the apps differ: `isNativeApp()` (read from the bridge Capacitor's shell adds, so the web app doesn't load Capacitor to find out), and helpers that do the web's thing in a browser and the plugin's in the app. Plugins are loaded only when first used, so they're not in the web's first download. The plugins: `@capacitor/app`, `@capacitor/browser`, `@capacitor/filesystem`, `@capacitor/haptics` and `@capacitor/share`; after adding one, `npm run native` registers it in both projects.
- Native changes so far, all in `ios/`: `audio` in `UIBackgroundModes` (`App/App/Info.plist`), and the audio session set to playback alongside other apps' music in `AppDelegate.swift`, for the alarms when locked (below).
- The icon and splash screen are still Capacitor's placeholders.

## The iPhone app without Xcode

The current Xcode needs a Mac with Apple silicon. Without one, GitHub builds the app on a cloud Mac (`.github/workflows/ios.yml`):

- **On a pull request** that changes what the iPhone app is made from (`ios/`, `src/app/shared/native/`, `package-lock.json` or the Capacitor config), it checks that the app compiles. Other pull requests skip it, as a cloud Mac uses up the Actions allowance much faster than Linux.
- **By hand** (Actions → iPhone app → Run workflow), it opens the app in a simulator too, and keeps a screenshot with the run for 14 days.

Neither is signed, so neither can go on a phone. That's for **TestFlight**, below.

## Putting it on an iPhone (TestFlight)

`.github/workflows/testflight.yml` signs the app on a cloud Mac and uploads it to TestFlight, only by hand: Actions → TestFlight → Run workflow. Once Apple has processed the build, install it from the TestFlight app on the iPhone. A build lasts 90 days. Each gets its build number from the run; the version people see is `MARKETING_VERSION` in the Xcode project.

Set up once, by Dan (who joined the Apple Developer Program in December 2026):

1. **Register the bundle ID** at [developer.apple.com](https://developer.apple.com/account/resources/identifiers/list): an App ID, explicit, `com.loopworkouts.app`.
2. **Add the app** in [App Store Connect](https://appstoreconnect.apple.com/apps): a new iOS app with that bundle ID.
3. **Make an API key** there (Users and Access → Integrations → App Store Connect API, a Team key), with the Admin role, so Apple can make and keep the signing certificate itself. The `.p8` file downloads only once.
4. **Save four secrets** in this GitHub repository (Settings → Secrets and variables → Actions): `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_PRIVATE_KEY` (everything in the `.p8` file). Never commit the key, or paste it into a chat.
5. **Add yourself as a tester** in the app's TestFlight tab (an internal group), and install TestFlight on the iPhone.

The app is built unsigned and signed as it's exported, so a capability that needs an entitlement, such as Sign in with Apple, will need the build signed too. `PrivacyInfo.xcprivacy` gives Apple the reason for each API it asks about: so far, file dates, for `@capacitor/filesystem`. Check a new plugin's README for its own. `ITSAppUsesNonExemptEncryption` in `Info.plist` says the app has no encryption of its own, only HTTPS.

## The first test: alarms when locked (ALM-2)

The main reason for an app. On the web, an iPhone stops the alarms when it's locked by hand. In the app, with the `audio` background mode, iOS should keep the app running while its audio plays, so the same Web Audio alarms should keep sounding. On a real iPhone (a simulator doesn't lock the same way):

1. `npm run native`, then `npx cap open ios`, and run it on the phone from Xcode (a free Apple ID can sign it for a week).
2. Start a workout of timed steps of 20 seconds or so, with Countdown beeps on, and lock the phone with its side button. Do the beeps carry on, on time, for a few minutes?
3. Again with music playing in another app: does the music keep playing, with the beeps over it?
4. Unlock: is the workout where it should be, and does Pause still stop the beeps?
5. The same on an Android phone, from Android Studio.

If the beeps stop when locked, the fallback is a local notification with the alarm's sound for each one coming up (`@capacitor/local-notifications`), as in the [alarms](features/alarms.md) platform notes. Write down what happened there, and in `TODO.md`.

## Before the stores

What's different in the app's WebView, to sort before the App Store and Google Play (each feature's **Native apps** platform note says more):

- **Sign in with Apple:** the App Store asks for it beside Google's (SYN-7 in `TODO.md`).
- **Keep screen on**, a plugin if the WebView has no Wake Lock (try it on a phone).
- **The icon and splash screen.**
- **App Store review** turns down apps that are only a website in a wrapper (guideline 4.2). This one works offline, and with native alarms, vibration and Sign in with Apple it does more than the site; say so in the review notes.

**Signing in with Google** comes back to the app (`finishAppSignIn()`; see [backup and sync](features/backup-and-sync.md#platform-notes)): it worked on Dan's iPhone on 2026-12-21, from TestFlight.

Done, but not yet tried on a phone: **Export** through the share sheet; **vibration** through `@capacitor/haptics`; **analytics** left out in the app (`startAnalytics()`), as Vercel's scripts come from the website; and **the run logged on going to the background** (`onAppPause()`), as `pagehide` may not come. The old address's move (`AddressMove`) does nothing there already, as the app isn't on that address.
