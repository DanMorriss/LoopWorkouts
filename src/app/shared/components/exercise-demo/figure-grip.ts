import { ExerciseMotion, Grip, Kit } from '../../../models/exercise-motion';
import {
    add3,
    cross3,
    length3,
    Limb3,
    normalize3,
    scale3,
    Skeleton,
    square3,
    sub3,
    Vec3,
} from '../../../models/exercise-skeleton';

const HELD_PROPS = [
    'barbell',
    'barbell-on-back',
    'dumbbell',
    'dumbbells',
    'kettlebell',
    'ab-wheel',
    'band',
];
const HELD_KIT = ['bar', 'bars', 'cable', 'landmine'];

/** How the hands hold what's in them in `motion`, or null if there's nothing, so they're open. */
export function gripOf({ grip, props = [], kit = [] }: ExerciseMotion): Grip | null {
    const holding =
        props.some((prop) => HELD_PROPS.includes(prop)) ||
        kit.some(({ kind }) => HELD_KIT.includes(kind));
    if (!holding) {
        return null;
    }
    // Bars running front to back can only be held palms in
    return grip ?? (kit.some(({ kind }) => kind === 'bars') ? 'in' : 'over');
}

/**
 * The way the thumb of `arm`'s hand points along what it holds, square to the forearm: in
 * towards the other hand (overhand), out from it (underhand), or, palms in, forwards for a
 * hanging arm and up for one held out in front. Dumbbells turn between them (`Pose.palmsIn`).
 */
export function thumbWay(skeleton: Skeleton, arm: Limb3, grip: Grip): Vec3 {
    const { right, forward } = skeleton;
    const forearm = normalize3(sub3(arm.end, arm.mid));
    const across = square3(right, forearm, square3(forward, forearm, [0, 1, 0]));
    const palmsIn = grip === 'in' ? 1 : skeleton.palmsIn;
    const sideways = scale3(across, grip === 'under' ? arm.side : -arm.side);
    if (!palmsIn) {
        return sideways;
    }
    const ahead = cross3(right, forearm);
    const neutral = length3(ahead) > 0.1 ? normalize3(ahead) : square3(forward, forearm, across);
    return square3(add3(scale3(sideways, 1 - palmsIn), scale3(neutral, palmsIn)), forearm, neutral);
}

/** Whether `arm`, the first or second (`index`), has hold of what `motion` puts in the hands. */
export function holds({ props = [], kit = [] }: ExerciseMotion, skeleton: Skeleton, index: number) {
    if (props.includes('kettlebell')) {
        return length3(sub3(skeleton.arms[index].end, skeleton.bell)) < 12;
    }
    return index === 0 || !props.includes('dumbbell') || kit.some(({ kind }) => kind === 'cable');
}

const smooth = (t: number) => {
    const clamped = Math.min(1, Math.max(0, t));
    return clamped * clamped * (3 - 2 * clamped);
};

/** How high what's under `point` is: the floor, or a level bench or box it's just over. */
export function heightUnder(point: Vec3, { kit = [], view }: ExerciseMotion): number {
    const along = view === 'side' ? point[0] : -point[2];
    const level = (piece: Kit) => {
        if (piece.kind !== 'pad' && piece.kind !== 'block') {
            return 0;
        }
        const [x0, x1] = [piece.from[0], piece.to[0]].sort((a, b) => a - b);
        const sloped = piece.kind === 'pad' && Math.abs(piece.from[1] - piece.to[1]) > 4;
        const top = Math.max(-piece.from[1], -piece.to[1]) + (piece.kind === 'pad' ? 3.5 : 0);
        const over = along > x0 - 6 && along < x1 + 6 && Math.abs(point[1] - top) < 14;
        return over && !sloped ? top : 0;
    };
    return Math.max(0, ...kit.map(level));
}

/** An open hand flat on what's under it: how flat (0 to 1), where its wrist is, and its fingers' way. */
export interface Planted {
    readonly flat: number;
    readonly wrist: Vec3;
    readonly fingers: Vec3;
}

/** How `arm`'s open hand lies on what's under it, if it's low enough to, its palm down. */
export function planted(skeleton: Skeleton, arm: Limb3, height: number): Planted {
    const way = normalize3(sub3(arm.end, arm.mid));
    const level = ([x, , z]: Vec3): Vec3 => [x, 0, z];
    const out = length3(level(way));
    // On along the forearm if it's lying down; under one coming down, towards the head
    const fingers = add3(
        scale3(level(way), 3 * out),
        add3(scale3(level(skeleton.up), 1 - out), scale3(level(skeleton.forward), 0.2))
    );
    return {
        flat: smooth((height + 13 - arm.end[1]) / 8),
        wrist: [arm.end[0], height + 2.2, arm.end[2]],
        fingers: length3(fingers) > 1e-3 ? normalize3(fingers) : skeleton.forward,
    };
}
