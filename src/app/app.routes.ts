import { inject } from '@angular/core';
import { CanActivateFn, Routes } from '@angular/router';
import { confirmLeaving } from './shared/navigation/leave-check';
import { ExerciseStore } from './shared/state/exercise-store.service';
import { HistoryStore } from './shared/state/history-store.service';
import { WorkoutStore } from './shared/state/workout-store.service';
import { welcomeFirst } from './welcome/welcome-first';

// Pages that read the history wait for it to load, so they don't show it empty at first
const historyLoaded: CanActivateFn = () => inject(HistoryStore).ready.then(() => true);
// Failing to load what it waits for (offline, say), a page opens without it
const opens = () => true;
// Pages that show or save exercises wait for the built-in ones, which aren't in the first
// download
const exercisesLoaded: CanActivateFn = () => inject(ExerciseStore).load().then(opens, opens);
// Pages that show, plan or run workouts wait for the ready-made ones (LIB-6), which load
// only then, as they bring the built-in exercises with them
const readyMadeLoaded: CanActivateFn = () =>
    inject(WorkoutStore).loadReadyMade().then(opens, opens);

export const routes: Routes = [
    // The app opens on Home: the workouts due today, the workout to do next and the muscles worked this week
    { path: '', pathMatch: 'full', redirectTo: 'home' },
    {
        path: 'home',
        // A device new to the app is welcomed first, to sign in or go on as a guest
        canActivate: [historyLoaded, welcomeFirst, exercisesLoaded, readyMadeLoaded],
        loadComponent: () => import('./home/home.component').then((m) => m.HomeComponent),
    },
    {
        path: 'welcome',
        loadComponent: () => import('./welcome/welcome.component').then((m) => m.WelcomeComponent),
    },
    {
        // Asked once, after the welcome screen: your name, goal, equipment, body and units, and
        // the week to start with, whose ready-made workouts it waits for, to offer and start
        path: 'welcome/setup',
        canActivate: [exercisesLoaded, readyMadeLoaded],
        loadComponent: () =>
            import('./welcome/setup/setup.component').then((m) => m.SetupComponent),
    },
    {
        path: 'setup',
        canActivate: [exercisesLoaded],
        canDeactivate: [confirmLeaving],
        loadComponent: () =>
            import('./workout-setup/workout-setup.component').then((m) => m.WorkoutSetupComponent),
    },
    {
        path: 'library',
        // The history too, as yours are listed by when each was last done (LIB-11)
        canActivate: [exercisesLoaded, historyLoaded, readyMadeLoaded],
        loadComponent: () =>
            import('./workout-library/workout-library.component').then(
                (m) => m.WorkoutLibraryComponent
            ),
    },
    {
        // A workout's details, over the library
        path: 'library/:id',
        canActivate: [exercisesLoaded, historyLoaded, readyMadeLoaded],
        loadComponent: () =>
            import('./workout-library/workout-details/workout-details.component').then(
                (m) => m.WorkoutDetailsComponent
            ),
    },
    {
        // The ready-made workouts are listed on Workouts now (LIB-6), with yours
        path: 'ready-made',
        pathMatch: 'full',
        redirectTo: 'library',
    },
    {
        // A ready-made workout's page until 2026-11-06, which is its Details now
        path: 'ready-made/:id',
        redirectTo: ({ params }) => `/library/builtin:${params['id']}`,
    },
    {
        path: 'plan',
        canActivate: [exercisesLoaded, historyLoaded, readyMadeLoaded],
        loadComponent: () => import('./plan/plan.component').then((m) => m.PlanComponent),
    },
    {
        // The ready-made plans (PLN-6), from Today or the Plan page
        path: 'ready-made-plans',
        canActivate: [exercisesLoaded, readyMadeLoaded],
        loadComponent: () =>
            import('./plan/ready-made-plans/ready-made-plans.component').then(
                (m) => m.ReadyMadePlansComponent
            ),
    },
    {
        // One of its exercises, over a ready-made plan's workout, and back to it
        path: 'ready-made-plans/:workoutId/:id',
        canActivate: [exercisesLoaded, historyLoaded],
        data: { inPlan: true },
        loadComponent: () =>
            import('./exercises/exercise-page/exercise-page.component').then(
                (m) => m.ExercisePageComponent
            ),
    },
    {
        // One of a ready-made plan's workouts, from its card: to look at or start, and back there
        path: 'ready-made-plans/:id',
        canActivate: [exercisesLoaded, readyMadeLoaded],
        loadComponent: () =>
            import(
                './workout-library/ready-made/ready-made-workout/ready-made-workout.component'
            ).then((m) => m.ReadyMadeWorkoutComponent),
    },
    {
        // One of its exercises, over a workout's details, and back to them
        path: 'library/:workoutId/:id',
        canActivate: [exercisesLoaded, historyLoaded, readyMadeLoaded],
        loadComponent: () =>
            import('./exercises/exercise-page/exercise-page.component').then(
                (m) => m.ExercisePageComponent
            ),
    },
    {
        path: 'exercises',
        canActivate: [exercisesLoaded, historyLoaded],
        loadComponent: () =>
            import('./exercises/exercise-list.component').then((m) => m.ExerciseListComponent),
    },
    {
        path: 'exercises/:id',
        canActivate: [exercisesLoaded, historyLoaded],
        loadComponent: () =>
            import('./exercises/exercise-page/exercise-page.component').then(
                (m) => m.ExercisePageComponent
            ),
    },
    {
        path: 'history',
        canActivate: [exercisesLoaded, historyLoaded, readyMadeLoaded],
        loadComponent: () => import('./history/history.component').then((m) => m.HistoryComponent),
    },
    {
        path: 'account',
        loadComponent: () => import('./account/account.component').then((m) => m.AccountComponent),
    },
    // You's rows, each a page that slides in over it
    {
        path: 'account/profile',
        loadComponent: () =>
            import('./account/profile/profile.component').then((m) => m.ProfileComponent),
    },
    {
        path: 'account/weights',
        loadComponent: () =>
            import('./account/weights/weights.component').then((m) => m.WeightsComponent),
    },
    {
        path: 'account/sync',
        loadComponent: () =>
            import('./account/sync/sync-page.component').then((m) => m.SyncPageComponent),
    },
    {
        path: 'account/membership',
        loadComponent: () =>
            import('./account/membership/membership.component').then((m) => m.MembershipComponent),
    },
    // Sent with a code for a free membership (MEM-1), as it's short
    { path: 'redeem', redirectTo: 'account/membership' },
    {
        path: 'account/backup',
        loadComponent: () =>
            import('./account/your-data/your-data.component').then((m) => m.YourDataComponent),
    },
    {
        path: 'account/leaving',
        loadComponent: () =>
            import('./account/leaving/leaving.component').then((m) => m.LeavingComponent),
    },
    {
        path: 'account/about',
        loadComponent: () =>
            import('./account/about/about.component').then((m) => m.AboutComponent),
    },
    {
        path: 'settings',
        loadComponent: () =>
            import('./settings/settings.component').then((m) => m.SettingsComponent),
    },
    {
        // Help (NAV-7): the questions people ask, from You or a ? link
        path: 'help',
        loadComponent: () => import('./help/help.component').then((m) => m.HelpComponent),
    },
    {
        path: 'privacy',
        loadComponent: () => import('./legal/privacy.component').then((m) => m.PrivacyComponent),
    },
    {
        path: 'terms',
        loadComponent: () => import('./legal/terms.component').then((m) => m.TermsComponent),
    },
    {
        path: 'workout',
        canActivate: [exercisesLoaded, readyMadeLoaded],
        loadComponent: () => import('./workout/workout.component').then((m) => m.WorkoutComponent),
    },
    // The workout page was /timer until October 2026, so links and bookmarks to it still work
    { path: 'timer', redirectTo: 'workout' },
    // Tools for writing the app, only in development builds (ngDevMode is false in a
    // production one, which leaves them out altogether)
    ...(ngDevMode
        ? [
              {
                  // Posing the exercises' demos (EXR-13): src/app/dev/pose-tool/
                  path: 'dev/pose',
                  canActivate: [exercisesLoaded],
                  loadComponent: () =>
                      import('./dev/pose-tool/pose-tool.component').then(
                          (m) => m.PoseToolComponent
                      ),
              },
          ]
        : []),
];
