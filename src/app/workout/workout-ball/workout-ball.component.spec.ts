import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkoutBallComponent } from './workout-ball.component';

describe('WorkoutBallComponent', () => {
    let fixture: ComponentFixture<WorkoutBallComponent>;
    const all = (selector: string) => [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(selector),
    ];

    beforeEach(() => {
        fixture = TestBed.createComponent(WorkoutBallComponent);
        fixture.componentRef.setInput('phase', 'work');
        fixture.componentRef.setInput('step', 'one');
        fixture.detectChanges();
    });
    afterEach(() => delete document.documentElement.dataset['theme']);

    it("has every kind of step's glass from the start, showing only the one it's on", () => {
        expect(all('.workout-ball__glass')).toHaveLength(3);
        expect(all('.workout-ball__glass--on').map((ball) => ball.className)).toEqual([
            expect.stringContaining('--work'),
        ]);

        fixture.componentRef.setInput('phase', 'reps');
        fixture.detectChanges();
        expect(all('.workout-ball__glass--on').map((ball) => ball.className)).toEqual([
            expect.stringContaining('--reps'),
        ]);
    });

    it("has the theme's own glass", () => {
        const picture = () => getComputedStyle(all('.workout-ball__glass--on')[0]).backgroundImage;
        document.documentElement.dataset['theme'] = 'dark';
        expect(picture()).toContain('work-dark.webp');
        document.documentElement.dataset['theme'] = 'light';
        expect(picture()).toContain('work-light.webp');
    });

    it('glides the reflection again for a new step, even of the same kind, and only then', () => {
        const first = all('.workout-ball__window')[0];
        fixture.detectChanges();
        expect(all('.workout-ball__window')).toEqual([first]);

        fixture.componentRef.setInput('step', 'two');
        fixture.detectChanges();
        expect(all('.workout-ball__window')).toHaveLength(1);
        expect(all('.workout-ball__window')[0]).not.toBe(first);
    });

    it("keeps its layers to itself, so none covers the face's words", () => {
        expect(getComputedStyle(fixture.nativeElement).isolation).toBe('isolate');
    });
});
