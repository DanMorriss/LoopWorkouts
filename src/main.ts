import {
    EnvironmentInjector,
    inject,
    isDevMode,
    provideAppInitializer,
    runInInjectionContext,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { sendSignInToAccount } from './app/account/sign-in-landing';
import { startAnalytics } from './app/analytics';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { AddressMove } from './app/nav/moved-banner/address-move.service';
import { keepsItself, NewVersionService } from './app/nav/new-version.service';
import { reloadOnStaleCode } from './app/nav/stale-code';
import { onAppLink } from './app/shared/native/app-link';
import { AlarmService } from './app/shared/alarms/alarm.service';
import { ActiveRunService } from './app/shared/run/active-run.service';
import { DeviceDataService } from './app/shared/state/device-data.service';
import { needsBuiltInExercises, prepareSavedData } from './app/shared/state/migrate';
import { ThemeService } from './app/shared/theme/theme.service';
import { SyncStarter } from './app/sync/sync-starter.service';

bootstrapApplication(AppComponent, {
    providers: [
        // A tab on an older build loads the page afresh when the page's code has gone
        provideRouter(routes, withNavigationErrorHandler(reloadOnStaleCode)),
        // Opens with no signal, from what it keeps of itself (tools/build-service-worker.mjs),
        // fetched once the app's drawn so the first visit doesn't wait on it
        provideServiceWorker('ngsw-worker.js', {
            enabled: !isDevMode() && keepsItself(location.hostname),
            registrationStrategy: 'registerWhenStable:30000',
        }),
        provideAppInitializer(() => {
            // Saved data from an old version is brought up to date first, as the services
            // below read it; only a device that needs the built-in exercises for that waits
            // for them to load (see prepareSavedData())
            const injector = inject(EnvironmentInjector);
            const start = () => runInInjectionContext(injector, startServices);
            return needsBuiltInExercises() ? prepareSavedData().then(start) : start();
        }),
    ],
}).catch((err) => console.error(err));

/** What runs on every page from the start. Call it in an injection context. */
function startServices() {
    // A sign-in coming back to the wrong page goes on to the Account tab, which reads it
    sendSignInToAccount(location, history);
    // In the iPhone and Android apps, it comes back by a link that opens the app
    const injector = inject(EnvironmentInjector);
    onAppLink((url) => {
        void import('./app/account/app-sign-in').then(({ finishAppSignIn }) =>
            runInInjectionContext(injector, () => finishAppSignIn(url))
        );
    });
    // Start listening for the first tap straight away, so sound is unlocked by the time a
    // workout starts (browsers only allow sound after an interaction)
    inject(AlarmService);
    // Apply the theme setting, and keep following it
    inject(ThemeService);
    // Pick up a workout already going (after a refresh), whichever page this is
    inject(ActiveRunService);
    // Start again empty if another tab clears this device
    inject(DeviceDataService);
    // Sync, if this device is signed in (loading its code only then)
    inject(SyncStarter).startIfSignedIn();
    // On the old address, move to loopworkouts.com once nothing here would be lost
    inject(AddressMove).start();
    // Say when there's a new version of the app to start
    inject(NewVersionService).start();
}

// Count page views and measure how fast pages are (anonymously, with no cookies), once the
// app is on its way
startAnalytics(routes.flatMap((route) => route.path ?? []));
