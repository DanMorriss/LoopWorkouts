import { add3, cross3, normalize3, scale3, sub3, Vec3 } from '../../../models/exercise-skeleton';

/** A tube to make of a hand: its middle line, how wide it is along it, and the way its width goes. */
export interface HandPiece {
    readonly path: readonly Vec3[];
    /** Half its width and half its thickness at each point. */
    readonly size: readonly (readonly [number, number])[];
    readonly across: Vec3;
}

/** Along the hand from the wrist, ahead of it (the way its palm faces) and out to the thumb's side. */
type Point = readonly [along: number, ahead: number, out: number];

/**
 * The middle of a hand is where its kit's bar runs, side to side, `BAR` cm along it from the
 * wrist. A grip's fingers go round that; an open hand's go on straight, a little bent.
 */
const BAR = 7;

/** Each finger, from the thumb's side: how far out it is, its length and its thickness. */
const FINGERS = [
    [2.9, 7.3, 0.92],
    [1, 8.1, 0.96],
    [-0.9, 7.6, 0.92],
    [-2.7, 6, 0.8],
] as const;

const PALM: readonly (readonly [Point, number, number])[] = [
    [[-1.5, 0, 0], 2.5, 1.9],
    [[0.8, 0, 0], 2.7, 1.9],
    [[3, 0, 0.1], 3.5, 1.75],
    [[5.5, 0, 0.1], 4, 1.6],
    [[7.6, 0, 0.1], 4, 1.4],
    [[9, 0, 0.1], 3.7, 1.1],
    [[9.6, 0, 0.1], 3, 0.5],
];

/**
 * A hand's pieces, `size` times as big as a man's, from its wrist pointing `along`, its palm
 * facing `ahead`, and its thumb out to `out`: round a bar if it's `gripping`.
 */
export function handPieces(
    wrist: Vec3,
    along: Vec3,
    ahead: Vec3,
    out: Vec3,
    size: number,
    gripping: boolean
): HandPiece[] {
    const place = ([a, b, c]: Point): Vec3 =>
        add3(wrist, scale3(add3(add3(scale3(along, a), scale3(ahead, b)), scale3(out, c)), size));
    // A grip's palm is behind the bar, which would run through an open one
    const back = gripping ? -2.3 : 0;
    const palm: HandPiece = {
        path: PALM.map(([[a, b, c]]) => place([a, b + back * Math.min(1, Math.max(0, a / 4)), c])),
        size: PALM.map(([, wide, thick]) => [wide * size, thick * size]),
        across: out,
    };
    const fingers = FINGERS.map(([c, length, thick]): HandPiece => {
        const steps = 12;
        const path = Array.from({ length: steps + 1 }, (_, i): Vec3 => {
            const t = i / steps;
            if (!gripping) {
                const bend = 0.9 * t * t;
                return place([8.4 + length * t, bend, c * (1 + 0.16 * t)]);
            }
            // From the knuckles, round the bar and back towards the palm
            const round = (-35 + 215 * t) * (Math.PI / 180);
            const reach = 2.75;
            const start = 1 - Math.min(1, t * 4);
            return place([
                BAR + reach * Math.cos(round) - 0.4 * start,
                reach * Math.sin(round) - 0.4 * start,
                c * 0.97,
            ]);
        });
        return { path, size: taper(steps, thick * size), across: out };
    });
    const thumbPath: Point[] = gripping
        ? [
              [2.4, -1.4, 2.4],
              [4, -0.6, 3.7],
              [5, 1, 4.1],
              [5.6, 2.7, 3.4],
              [6, 3.7, 1.9],
              [6.2, 3.9, 0.5],
          ]
        : [
              [2, 0.2, 2.2],
              [3.8, 0.8, 4],
              [5.6, 1.3, 5.4],
              [7.4, 1.5, 6.3],
              [9, 1.5, 6.8],
          ];
    const path = thumbPath.map(place);
    const thumb: HandPiece = {
        path,
        size: path.map((_, i) => {
            const t = i / (path.length - 1);
            const thick = (i === path.length - 1 ? 0.5 : 1.3 - 0.35 * t) * size;
            return [thick, thick];
        }),
        across: normalize3(cross3(normalize3(sub3(path[path.length - 1], path[0])), ahead)),
    };
    return [palm, ...fingers, thumb];
}

/** A finger's width along it: narrower to its tip, which is round, with its joints a bit wider. */
function taper(steps: number, thick: number): [number, number][] {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const knuckle = 0.05 * Math.cos((t - 0.38) * 2 * Math.PI * 2.6);
        const tip = t > 0.86 ? Math.sqrt(Math.max(0.06, 1 - ((t - 0.86) / 0.145) ** 2)) : 1;
        const half = thick * (1.03 - 0.2 * t + knuckle) * tip;
        return [half, half];
    });
}
