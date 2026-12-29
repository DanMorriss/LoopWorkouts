import { BUILT_IN_EXERCISE_MOTION } from '../../../models/built-in-exercise-motion';
import { ExerciseMotion, loopLength, poseAt } from '../../../models/exercise-motion';
import { dot3, length3, normalize3, skeletonOf, sub3 } from '../../../models/exercise-skeleton';
import { gripOf, heightUnder, holds, onWall, planted, thumbWay } from './figure-grip';

const motionOf = (id: string) =>
    (BUILT_IN_EXERCISE_MOTION as Record<string, ExerciseMotion>)[`builtin:${id}`];
const skeletonAt = (id: string, frame = 0) => {
    const motion = motionOf(id);
    return skeletonOf(motion.frames[frame].pose, motion);
};

describe('gripOf', () => {
    it.each([
        ['bench-press', 'over'],
        ['pull-up', 'over'],
        ['chin-up', 'under'],
        ['dumbbell-curl', 'under'],
        ['dip', 'in'],
        ['push-up', null],
    ])('holds a %s %s', (id, grip) => {
        expect(gripOf(motionOf(id))).toBe(grip);
    });
});

describe('thumbWay', () => {
    it('points the thumbs in overhand, out underhand and ahead palms in', () => {
        const skeleton = skeletonAt('deadlift', 2);
        for (const arm of skeleton.arms) {
            const out = (grip: 'over' | 'under' | 'in') =>
                dot3(thumbWay(skeleton, arm, grip), skeleton.right) * arm.side;
            expect(out('over')).toBeLessThan(-0.9);
            expect(out('under')).toBeGreaterThan(0.9);
            expect(Math.abs(out('in'))).toBeLessThan(0.2);
            const ahead = dot3(thumbWay(skeleton, arm, 'in'), skeleton.forward);
            expect(ahead).toBeGreaterThan(0.7);
        }
    });

    it('is square to the forearm', () => {
        const skeleton = skeletonAt('dumbbell-curl', 1);
        for (const arm of skeleton.arms) {
            const forearm = normalize3(sub3(arm.end, arm.mid));
            expect(dot3(thumbWay(skeleton, arm, 'under'), forearm)).toBeCloseTo(0);
        }
    });
});

describe('holds', () => {
    const holding = (id: string, frame: number) =>
        [0, 1].map((arm) => holds(motionOf(id), skeletonAt(id, frame), arm));

    it('is only the hand a kettlebell is in, or both', () => {
        expect(holding('kettlebell-press', 0)).toEqual([true, false]);
        expect(holding('kettlebell-swing', 0)).toEqual([true, true]);
    });

    it('keeps both hands on the bell all the way round a halo', () => {
        for (const id of ['kettlebell-halo', 'devils-halo']) {
            motionOf(id).frames.forEach((_, frame) =>
                expect(holding(id, frame)).toEqual([true, true])
            );
        }
    });

    it("leaves the hand that's on the bench in a dumbbell row open", () => {
        expect(holding('dumbbell-row', 0)).toEqual([true, false]);
    });
});

describe('onWall', () => {
    it.each(['standing-calf-stretch', 'side-leg-swing'])(
        'keeps the hands flat and still on the wall through a %s',
        (id) => {
            const motion = motionOf(id);
            expect(motion.handsOnWall).toBe(true);
            const handsAt = (part: number) => {
                const skeleton = skeletonOf(poseAt(motion, loopLength(motion) * part), motion);
                return skeleton.arms.map((arm) => onWall(skeleton, arm));
            };
            const first = handsAt(0);
            for (const part of [0, 0.25, 0.5, 0.75]) {
                handsAt(part).forEach(({ fingers, palm, wrist }, i) => {
                    expect(fingers).toEqual([0, 1, 0]);
                    // The figure faces +x, and so the wall
                    expect(palm[0]).toBeGreaterThan(0.99);
                    expect(length3(sub3(wrist, first[i].wrist))).toBeLessThan(1);
                });
            }
        }
    );
});

describe('planted', () => {
    const flat = (id: string, frame: number, arm: number) => {
        const skeleton = skeletonAt(id, frame);
        const { end } = skeleton.arms[arm];
        return planted(skeleton, skeleton.arms[arm], heightUnder(end, motionOf(id))).flat;
    };

    it('lays a hand on the floor or a bench flat, and no other', () => {
        expect(flat('push-up', 0, 0)).toBeGreaterThan(0.9);
        expect(flat('dumbbell-row', 0, 1)).toBeGreaterThan(0.9);
        expect(flat('bodyweight-squat', 0, 0)).toBe(0);
    });

    it.each(['push-up', 'diamond-push-up', 'pike-push-up', 'cobra-stretch', 'cat-cow'])(
        'keeps the hands still on the floor through a %s',
        (id) => {
            const motion = motionOf(id);
            const handsAt = (part: number) => {
                const skeleton = skeletonOf(poseAt(motion, loopLength(motion) * part), motion);
                return skeleton.arms.map((arm) => planted(skeleton, arm, 0));
            };
            const first = handsAt(0);
            for (const part of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
                handsAt(part).forEach(({ fingers, wrist }, i) => {
                    expect(dot3(fingers, first[i].fingers)).toBeGreaterThan(0.99);
                    expect(length3(sub3(wrist, first[i].wrist))).toBeLessThan(1);
                });
            }
        }
    );

    it("turns a diamond push-up's fingers in towards each other", () => {
        const skeleton = skeletonAt('diamond-push-up');
        for (const arm of skeleton.arms) {
            const { fingers } = planted(skeleton, arm, 0);
            expect(dot3(fingers, skeleton.right) * arm.side).toBeLessThan(-0.5);
        }
    });

    it("points a push-up's fingers towards its head", () => {
        const skeleton = skeletonAt('push-up');
        const { fingers, wrist } = planted(skeleton, skeleton.arms[0], 0);
        expect(dot3(fingers, skeleton.up)).toBeGreaterThan(0.8);
        expect(fingers[1]).toBeCloseTo(0);
        expect(wrist[1]).toBeLessThan(5);
    });
});
