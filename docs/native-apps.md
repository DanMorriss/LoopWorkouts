# Native apps

The iPhone and Android apps are this web app in a native shell, with [Capacitor](https://capacitorjs.com): one codebase for the web, iPhone and Android. Decided with Dan on 2026-12-07, in place of a separate SwiftUI app. The app's code, sync and tests are the same everywhere; what a phone does better than a browser comes from Capacitor's plugins, called from TypeScript. The Watch app waits: Apple only takes Watch apps written in Swift, so it would be a small Swift app beside the iPhone one, getting the workout from the phone.

## How it's built

- `capacitor.config.ts` names the app (`com.loopworkouts.app`, Loop Workouts) and where the built web app is (`dist/loop-workouts/browser`).
- `ios/` is the Xcode project (Swift Package Manager, no CocoaPods) and `android/` the Android Studio one, both made by `cap add` and kept in git. The web app copied into them isn't (their `.gitignore`s).
- `npm run native` builds the web app and copies it into both (`cap sync`). Then `npx cap open ios` (on a Mac, with Xcode) or `npx cap open android` (Android Studio) runs it on a phone or simulator. The Capacitor CLI needs Node 24, as `.nvmrc` says.
- `src/app/shared/native/` is where the web and the apps differ: `isNativeApp()` (read from the bridge Capacitor's shell adds, so the web app doesn't load Capacitor to find out), and helpers that do the web's thing in a browser and the plugin's in the app. Plugins are loaded only when first used, so they're not in the web's first download. The plugins: `@capacitor/app`, `@capacitor/browser`, `@capacitor/filesystem`, `@capacitor/haptics` and `@capacitor/share`; after adding one, `npm run native` registers it in both projects.
- Native changes so far, all in `ios/`: `audio` in `UIBackgroundModes` (`App/App/Info.plist`), the audio session set to playback alongside other apps' music in `AppDelegate.swift`, and the app's own alarm player (`App/App/AlarmPlayer.swift`, registered in `CapacitorView.swift`), for the alarms when locked (below).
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

## Alarms when locked (ALM-2)

The main reason for an app. On the web, an iPhone stops the alarms when it's locked.

**The first try (2026-12-21, Dan's iPhone, TestFlight):** the app played the alarms with Web Audio, as the website does. With the screen dark, neither sound nor vibration came. Locked with the screen still lit, the vibrations came, but no sound. In the background with the phone unlocked, there was vibration and no sound. On coming back, the timer was right, but "Sound off · tap to turn on" showed. Spotify playing alongside made no difference. So iOS stops the WebView's sound, and soon its timers too, once the app's out of sight: the `audio` background mode only keeps an app running while the app itself is playing.

**So the iPhone app plays them itself:** `AlarmService` hands each alarm, with its notes and vibration, to `AlarmPlayer.swift` (`NATIVE_ALARMS`, `src/app/shared/native/native-alarms.ts`), which plays each as it comes due. From the first booked to the last, it keeps playing silence between them, which keeps the app running locked. It makes the same triangle-wave beeps from the same notes, plays on silent and over other apps' music, and vibrates with `kSystemSoundID_Vibrate`. It's booked again whenever the page's alarms change (start, pause, Done, Skip, a setting), so a rep step or a wait for Start, which nothing after can be booked past, still needs the phone unlocked. A phone call or new headphones restart it. Android still uses Web Audio, untried.

**It works (2026-12-21, TestFlight 1.0 (6.1)):** the alarms played with the phone locked. The first build of it (5.1) was silent throughout, as the page never reached the player: Capacitor's plugin answers to any name, `then()` included, so a promise resolved with it waits for ever (#456; keep a plugin in an object, as `native-alarms.ts` does). Help and Settings now say the beeps go on locked, in the iPhone app only.

Still to try, from TestFlight, with Sound, Countdown beeps and Vibration on, and Keep screen on off:

1. A workout of timed steps (20 seconds of work, 10 of rest, for 5 minutes or so). Start it, lock the phone with the side button, and listen: do the beeps and vibrations carry on, on time, to the finish?
2. Again, letting the screen lock itself.
3. Again with music in another app: does it keep playing, with the beeps over it?
4. Unlock mid-workout: is it on the right step, with no "Sound off"? Does Pause stop the beeps, and Resume start them again?
5. Mid-workout, go to another app for a minute: do the beeps carry on?

If any of those fail, the fallback is a local notification for each alarm (`@capacitor/local-notifications`), as in the [alarms](features/alarms.md) platform notes.

## Before the stores

What's different in the app's WebView, to sort before the App Store and Google Play (each feature's **Native apps** platform note says more):

- **Sign in with Apple:** the App Store asks for it beside Google's (SYN-7 in `TODO.md`).
- **Keep screen on**, a plugin if the WebView has no Wake Lock (try it on a phone).
- **The icon and splash screen.**
- **App Store review** turns down apps that are only a website in a wrapper (guideline 4.2). This one works offline, and with native alarms, vibration and Sign in with Apple it does more than the site; say so in the review notes.

**Signing in with Google** comes back to the app (`finishAppSignIn()`; see [backup and sync](features/backup-and-sync.md#platform-notes)): it worked on Dan's iPhone on 2026-12-21, from TestFlight.

Done, but not yet tried on a phone: **Export** through the share sheet; **vibration** through `@capacitor/haptics`; **analytics** left out in the app (`startAnalytics()`), as Vercel's scripts come from the website; and **the run logged on going to the background** (`onAppPause()`), as `pagehide` may not come. The old address's move (`AddressMove`) does nothing there already, as the app isn't on that address.
