import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { Subject } from 'rxjs';

import { WorkoutStore } from '../shared/state/workout-store.service';
import { makeWorkout } from '../shared/testing/make-workout';
import { UndoService } from '../shared/undo/undo.service';
import { OLD_HOST } from './moved-banner/address-move.service';
import { keepsItself, NewVersionService } from './new-version.service';

@Component({ template: '' })
class BlankPage {}

describe('NewVersionService', () => {
    const MESSAGE = 'A new version is ready';
    let versionUpdates: Subject<{ type: string }>;
    let checks: number;
    let undo: UndoService;

    async function start(url: string, isEnabled = true) {
        versionUpdates = new Subject();
        checks = 0;
        const checkForUpdate = () => {
            checks++;
            return Promise.reject(new Error('offline'));
        };
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: '**', component: BlankPage }]),
                { provide: SwUpdate, useValue: { isEnabled, versionUpdates, checkForUpdate } },
            ],
        });
        await TestBed.inject(Router).navigateByUrl(url);
        undo = TestBed.inject(UndoService);
        TestBed.inject(NewVersionService).start();
    }

    function newVersion(type = 'VERSION_READY') {
        versionUpdates.next({ type });
        TestBed.tick();
    }

    beforeEach(() => localStorage.clear());
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
    });

    it('says a new version is ready, with Refresh, once', async () => {
        await start('/home?from=x');
        newVersion('VERSION_DETECTED');
        expect(undo.offer()).toBeNull();

        newVersion();
        expect(undo.offer()).toMatchObject({ message: MESSAGE, action: { label: 'Refresh' } });

        undo.dismiss();
        TestBed.tick();
        expect(undo.offer()).toBeNull();
    });

    it('waits for a page with nothing half done on it', async () => {
        await start('/setup/new');
        newVersion();
        expect(undo.offer()).toBeNull();

        await TestBed.inject(Router).navigateByUrl('/library');
        TestBed.tick();
        expect(undo.offer()?.message).toBe(MESSAGE);
    });

    it('waits for a workout to end', async () => {
        await start('/library');
        const active = vi.spyOn(TestBed.inject(WorkoutStore), 'activeWorkout');
        active.mockReturnValue(makeWorkout({ title: 'Legs' }));
        newVersion();
        expect(undo.offer()).toBeNull();

        active.mockReturnValue(null);
        await TestBed.inject(Router).navigateByUrl('/history');
        TestBed.tick();
        expect(undo.offer()?.message).toBe(MESSAGE);
    });

    it("waits for what's in the bar, rather than taking an Undo away", async () => {
        await start('/library');
        undo.offerUndo({ message: 'Deleted "Legs"', undo: () => undefined });
        newVersion();
        expect(undo.offer()?.message).toBe('Deleted "Legs"');

        undo.dismiss();
        TestBed.tick();
        expect(undo.offer()?.message).toBe(MESSAGE);
    });

    it('looks for one on coming back to the app, at most once an hour', async () => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1, 9) });
        await start('/home');
        const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));

        comeBack();
        expect(checks).toBe(0);
        vi.setSystemTime(new Date(2027, 0, 1, 10));
        comeBack();
        comeBack();
        expect(checks).toBe(1);
    });

    it('does nothing where the app keeps nothing of itself', async () => {
        await start('/home', false);
        expect(versionUpdates.observed).toBe(false);
    });

    it('keeps the app on the site, but not on its old address', () => {
        expect(keepsItself('www.loopworkouts.com')).toBe(true);
        expect(keepsItself(OLD_HOST)).toBe(false);
    });
});
