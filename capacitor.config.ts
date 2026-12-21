import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The iPhone and Android apps: this web app in a native shell (see docs/native-apps.md).
 * `npm run native` builds the web app and copies it into `ios/` and `android/`.
 */
const config: CapacitorConfig = {
    appId: 'com.loopworkouts.app',
    appName: 'Loop Workouts',
    webDir: 'dist/loop-workouts/browser',
    // Behind the page until it draws: the dark theme's, as the splash is, so neither flashes white
    backgroundColor: '#070b12',
};

export default config;
