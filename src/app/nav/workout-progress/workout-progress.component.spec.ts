import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Workout } from '../../models/workout';
import { ActiveRunService } from '../../shared/run/active-run.service';
import { WorkoutStore } from '../../shared/state/workout-store.service';
import { makeWorkout, reps, rest, work } from '../../shared/testing/make-workout';
import { WorkoutProgressComponent } from './workout-progress.component';

describe('WorkoutProgressComponent', () => {
    let fixture: ComponentFixture<WorkoutProgressComponent>;

    beforeEach(() => {
        vi.useFakeTimers();
        sessionStorage.clear();
        localStorage.clear();
    });
    afterEach(() => {
        fixture.destroy();
        vi.useRealTimers();
        sessionStorage.clear();
        localStorage.clear();
    });

    function start(workout: Workout) {
        TestBed.inject(WorkoutStore).setActiveWorkout(workout);
        fixture = TestBed.createComponent(WorkoutProgressComponent);
        fixture.detectChanges();
    }
    function advance(ms: number) {
        vi.advanceTimersByTime(ms);
        fixture.detectChanges();
    }
    const times = () =>
        [...fixture.nativeElement.querySelectorAll('.progress__times > span')].map((span) =>
            (span as HTMLElement).textContent?.trim()
        );
    const bar = () => fixture.nativeElement.querySelector('[role=progressbar]');

    it('says the time done and left to the second when every step is timed', () => {
        start(makeWorkout({ workSeconds: 3, restSeconds: 2, repeats: 2 }));
        expect(times()).toEqual(['00:00 done', '00:08 left']);

        advance(2000);
        expect(times()).toEqual(['00:02 done', '00:06 left']);
        expect(bar().getAttribute('aria-valuenow')).toBe('25');
    });

    it('says about how many minutes are left with rep steps, and those gone', () => {
        // 60s, then 10 reps guessed at 35s, twice over
        start(makeWorkout({ steps: [work(60), reps(10)], repeats: 2 }));
        expect(times()).toEqual(['<1 min done', 'about 3 min left']);

        advance(65_000);
        expect(times()).toEqual(['1 min done', 'about 2 min left']);
    });

    it('stands still while paused', () => {
        start(makeWorkout({ workSeconds: 30, repeats: 1 }));
        advance(5000);
        TestBed.inject(ActiveRunService).togglePause();
        advance(20_000);
        expect(times()).toEqual(['00:05 done', '00:25 left']);
    });

    it('has only the time done, and no fill, for one that runs until stopped', () => {
        start(makeWorkout({ steps: [work(60), rest(60)], repeats: 0 }));
        advance(130_000);
        expect(times()).toEqual(['2 min done', '']);
        expect(bar()).toBeNull();
    });

    it('counts a time limit down, in the accent colour for its last 10 seconds', () => {
        const nearlyUp = () => fixture.nativeElement.querySelector('.progress__left--nearly-up');
        start(makeWorkout({ workSeconds: 3, restSeconds: 2, timeLimitSeconds: 64 }));
        advance(12_000);
        expect(times()).toEqual(['00:12 done', '00:52 left']);
        expect(nearlyUp()).toBeNull();

        advance(43_000);
        expect(nearlyUp()).not.toBeNull();
    });
});
