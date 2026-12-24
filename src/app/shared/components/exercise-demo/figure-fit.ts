import { BufferGeometry, Mesh, Object3D, Vector3 } from 'three';

/** How far down the camera looks at the figure. */
export const LOOKING_DOWN = (10 * Math.PI) / 180;

/** How tall each band of a `Turned` is, in cm. */
const BAND = 4;
/** Every few points of a shape are enough to know how far it reaches. */
const EVERY = 5;
/** Room left round it, as a share of the picture. */
const ROOM = 1.05;

/**
 * How far out what's drawn reaches from the upright line it's turned round, at each height: the
 * shape it would sweep out if spun, so what fits it is in view from every side.
 */
export type Turned = Map<number, number>;

/** Adds every mesh shown in `scene`, but for `apart`, to `turned`, round a line at `x`, `z`. */
export function addReach(
    turned: Turned,
    scene: Object3D,
    [x, z]: readonly [number, number],
    apart: readonly Object3D[]
) {
    const point = new Vector3();
    scene.updateMatrixWorld(true);
    scene.traverseVisible((object) => {
        if (!(object instanceof Mesh) || apart.includes(object)) {
            return;
        }
        const position = (object.geometry as BufferGeometry).getAttribute('position');
        // Kit's shapes have few points, so all of theirs count
        const step = position.count > 400 ? EVERY : 1;
        for (let i = 0; i < position.count; i += step) {
            point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
            const band = Math.round(point.y / BAND);
            const out = Math.hypot(point.x - x, point.z - z);
            turned.set(band, Math.max(turned.get(band) ?? 0, out));
        }
    });
}

/** Where to look, and from how far, to fit it all in. */
export interface Fit {
    /** The height to look at. */
    readonly y: number;
    readonly distance: number;
}

/**
 * The nearest the camera can be with all of `turned` in view, whichever way it's turned, in a
 * picture `aspect` wide to its height, `tan` that of half the camera's angle up and down. What's
 * near the camera looks lower and bigger, so it looks a little below the middle.
 */
export function fitted(turned: Turned, aspect: number, tan: number): Fit {
    const bands = [...turned].map(([band, out]) => ({ y: band * BAND, out }));
    const heights = bands.map(({ y }) => y);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    const [sin, cos] = [Math.sin(LOOKING_DOWN), Math.cos(LOOKING_DOWN)];
    const distanceFrom = (lookAt: number) => {
        let distance = 0;
        for (const { y, out } of bands) {
            for (let turn = 0; turn <= 12; turn++) {
                const round = (turn * Math.PI) / 12;
                const [near, aside] = [Math.cos(round) * out, Math.sin(round) * out];
                const up = (y - lookAt) * cos - near * sin;
                const towards = (y - lookAt) * sin + near * cos;
                const needed = Math.max(Math.abs(up) / tan, aside / (tan * aspect)) * ROOM;
                distance = Math.max(distance, needed + towards);
            }
        }
        return distance;
    };
    let best: Fit = { y: (low + high) / 2, distance: Infinity };
    for (let i = 0; i <= 20; i++) {
        const y = low + ((high - low) * i) / 20;
        const distance = distanceFrom(y);
        if (distance < best.distance) {
            best = { y, distance };
        }
    }
    return best;
}
