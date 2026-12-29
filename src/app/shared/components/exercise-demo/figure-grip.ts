import { ExerciseMotion, Grip, Kit } from '../../../models/exercise-motion';
import {
    add3,
    cross3,
    dot3,
    length3,
    Limb3,
    normalize3,
    rotateAbout,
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

const smooth = (t: number) => {
    const clamped = Math.min(1, Math.max(0, t));
    return clamped * clamped * (3 - 2 * clamped);
};

/**
 * `way` made square to `forearm`, turning to straight up as the forearm comes to point out to
 * the side, where nothing's left of `way`: the thumb goes over the top, rather than flipping.
 */
function steady(way: Vec3, forearm: Vec3): Vec3 {
    const square = (to: Vec3) => sub3(to, scale3(forearm, dot3(to, forearm)));
    const flat = square(way);
    return normalize3(add3(flat, scale3(square([0, 1, 0]), 1 - smooth(length3(flat) / 0.5))));
}

/**
 * The way the thumb of `arm`'s hand points along what it holds, square to the forearm: in
 * towards the other hand (overhand), out from it (underhand), or, palms in, forwards for a
 * hanging arm and up for one held out in front. Dumbbells turn between them (`Pose.palmsIn`).
 */
export function thumbWay(skeleton: Skeleton, arm: Limb3, grip: Grip): Vec3 {
    const { right } = skeleton;
    const forearm = normalize3(sub3(arm.end, arm.mid));
    const palmsIn = grip === 'in' ? 1 : skeleton.palmsIn;
    const sideways = steady(scale3(right, grip === 'under' ? arm.side : -arm.side), forearm);
    if (!palmsIn) {
        return sideways;
    }
    const neutral = steady(cross3(right, forearm), forearm);
    return square3(add3(scale3(sideways, 1 - palmsIn), scale3(neutral, palmsIn)), forearm, neutral);
}

/** Whether `arm`, the first or second (`index`), has hold of what `motion` puts in the hands. */
export function holds({ props = [], kit = [] }: ExerciseMotion, skeleton: Skeleton, index: number) {
    if (props.includes('kettlebell')) {
        return length3(sub3(skeleton.arms[index].end, skeleton.bell)) < 12;
    }
    return index === 0 || !props.includes('dumbbell') || kit.some(({ kind }) => kind === 'cable');
}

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

/**
 * An open hand flat on what's under it, or on a wall: how flat (0 to 1), where its wrist is, and
 * the ways its fingers point and its palm faces.
 */
export interface Planted {
    readonly flat: number;
    readonly wrist: Vec3;
    readonly fingers: Vec3;
    readonly palm: Vec3;
}

/** How `arm`'s open hand lies on a wall in front (`ExerciseMotion.handsOnWall`), fingers up. */
export function onWall(skeleton: Skeleton, arm: Limb3): Planted {
    const right = rotateAbout(skeleton.right, [0, 0, 0], skeleton.up, -skeleton.twist);
    return {
        flat: 1,
        wrist: arm.end,
        fingers: [0, 1, 0],
        palm: normalize3(cross3([0, 1, 0], right)),
    };
}

/** How `arm`'s open hand lies on what's under it, if it's low enough to, its palm down. */
export function planted(skeleton: Skeleton, arm: Limb3, height: number): Planted {
    const way = normalize3(sub3(arm.end, arm.mid));
    const level = ([x, , z]: Vec3): Vec3 => [x, 0, z];
    // On along the forearm if it's lying down, the elbow on the floor too; otherwise the way the
    // body would face standing up, whichever way the forearm leans, so the hand stays put as the
    // elbow bends or the chest turns
    const lying = skeleton.fingersIn ? 0 : 1 - smooth((arm.mid[1] - height - 7) / 7);
    const right = rotateAbout(skeleton.right, [0, 0, 0], skeleton.up, -skeleton.twist);
    const ahead = cross3([0, 1, 0], right);
    const inwards = (skeleton.fingersIn * Math.PI) / 180;
    const turned = add3(
        scale3(normalize3(ahead), Math.cos(inwards)),
        scale3(right, -arm.side * Math.sin(inwards))
    );
    const fingers = add3(scale3(level(way), lying), scale3(level(turned), 1 - lying));
    return {
        flat: smooth((height + 13 - arm.end[1]) / 8),
        wrist: [arm.end[0], height + 2.2, arm.end[2]],
        fingers: length3(fingers) > 1e-3 ? normalize3(fingers) : skeleton.forward,
        palm: [0, -1, 0],
    };
}
