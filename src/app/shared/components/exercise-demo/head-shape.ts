import { lookUp, smoothed } from './torso-depth';

/**
 * The shape of the figure's head, which the drawings only give the width of, seen from the
 * front: how far its face and the back of it reach from its middle line, and its features. By
 * how far up the head it is, from under the chin (0) to its top (1), in cm on a head 21.7 tall.
 */
const FRONT = smoothed(
    [
        [0, 3],
        [0.02, 6.4],
        [0.05, 8],
        [0.11, 8.7],
        [0.18, 8.2],
        [0.27, 8.6],
        [0.36, 8.5],
        [0.46, 8.4],
        [0.55, 8.3],
        [0.63, 9],
        [0.74, 9.1],
        [0.85, 8],
        [0.94, 5.6],
        [0.98, 3.3],
        [1, 0.3],
    ] as [number, number][],
    7
);
const BACK = smoothed(
    [
        [0, 3.2],
        [0.12, 4.6],
        [0.25, 6.6],
        [0.4, 8.9],
        [0.58, 10.2],
        [0.74, 10],
        [0.87, 8],
        [0.95, 5.4],
        [0.98, 3.5],
        [1, 0.3],
    ] as [number, number][],
    7
);
/** Half its width, without its ears, which are pieces of their own. */
const WIDTH = smoothed(
    [
        [0, 1.6],
        [0.02, 3.2],
        [0.05, 4.2],
        [0.12, 5.1],
        [0.22, 6.1],
        [0.36, 6.9],
        [0.5, 7.4],
        [0.66, 7.7],
        [0.78, 7.4],
        [0.88, 6.2],
        [0.95, 4.4],
        [0.98, 2.9],
        [1, 0.3],
    ] as [number, number][],
    7
);

export const headFront = (up: number) => lookUp(FRONT, up);
export const headBack = (up: number) => lookUp(BACK, up);
export const headWidth = (up: number) => lookUp(WIDTH, up);

/** A smooth bump, 1 at `middle` and next to nothing two `wide`s from it. */
const bump = (at: number, middle: number, wide: number) => Math.exp(-(((at - middle) / wide) ** 2));

/** How far the face stands out at `up` the head and `across` it (cm): nose, eyes, cheeks, lips. */
export function faceAt(up: number, across: number): number {
    const side = Math.abs(across);
    // The nose: from between the eyes, out to its tip, and quickly in again under it
    const down = (0.58 - up) / 0.19;
    const nose =
        down > 0 && down < 1.25
            ? (down < 1 ? 0.35 + 2 * down : 2.35 * (1 - (down - 1) / 0.25)) *
              bump(side, 0, 1.05 + 0.65 * Math.min(1, down))
            : 0;
    const eyes = -1 * bump(side, 3, 1.5) * bump(up, 0.55, 0.05);
    const brow = 0.35 * bump(side, 2.8, 2.2) * bump(up, 0.63, 0.035);
    const cheeks = 0.55 * bump(side, 4.4, 1.5) * bump(up, 0.44, 0.07);
    const lips = 0.5 * bump(side, 0, 1.9) * (bump(up, 0.285, 0.022) + bump(up, 0.235, 0.022));
    const chin = 0.45 * bump(side, 0, 1.9) * bump(up, 0.1, 0.05);
    return nose + eyes + brow + cheeks + lips + chin;
}
