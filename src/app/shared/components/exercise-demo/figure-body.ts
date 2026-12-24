import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
    BODY_MODELS,
    BodyModel,
    DrawingPlace,
    LevelRow,
    LimbRow,
} from '../../../models/body-model';
import { BodyFigure, MuscleGroup } from '../../../models/exercise';
import {
    add3,
    cross3,
    dot3,
    length3,
    normalize3,
    scale3,
    sub3,
    Vec3,
} from '../../../models/exercise-skeleton';
import { BODY_FIGURES } from '../body-map/body-shapes';
import { handPieces } from './figure-hands';
import { faceAt, headBack, headFront, headWidth } from './head-shape';
import { lookUp, moundsAt, smoothed, TORSO_DEPTH } from './torso-depth';

/**
 * The 3D demo figure's body (EXR-13), made to look as the body map does: shaped from the body
 * map's own figure, measured (`body-model.ts`), and painted with its drawings, front and back,
 * so its muscles are the body map's shapes, in its colours, and raised in relief by the same
 * shapes (`paintRelief()`).
 *
 * Each part is made standing as the body map's figure stands ("at rest"), in cm: x forwards,
 * y up, z to its right. Its front faces are painted with the front drawing as if seen from in
 * front, and its back faces with the back drawing, so standing still and seen from in front
 * or behind, it's the body map.
 */

/**
 * The painted drawings: the front on the left half, the back on the right. 1024 square (2048
 * until 2026-11-12, which took four times as long to paint and upload, for the slowest part of
 * an exercise's page on a phone), still more than the figure's shown at.
 */
export const PAINT_SIZE = 1024;
const HALF = PAINT_SIZE / 2;
/**
 * How far inside a drawing's edge its wrap round a part stops, in cm: the side of a part, where
 * the front drawing meets the back, would otherwise show the drawing's edge as a line down it.
 */
const SEAM_INSET = 1.1;
/** How far round from a part's side the two drawings blend into each other (a cosine). */
const BLEND = 0.42;
/** Points round each part: enough that its edge looks smooth. */
const ROUND_PART = 36;

const fits = new Map<DrawingPlace, { x: number; y: number; scale: number }>();

/** How a body map drawing fits its half of the painting: its scale and where its corner is. */
function fit(place: DrawingPlace) {
    let found = fits.get(place);
    if (!found) {
        const [x, y, w, h] = place.viewBox.split(' ').map(Number);
        found = { x, y, scale: Math.min(HALF / w, PAINT_SIZE / h) };
        fits.set(place, found);
    }
    return found;
}

/** Where a point at rest lands on the painting, as a texture coordinate, from in front or behind. */
function paintAt(model: BodyModel, [, y, z]: Vec3, behind: boolean): [number, number] {
    const place = behind ? model.back : model.front;
    const { x: left, y: top, scale } = fit(place);
    // From in front the figure's right is on the drawing's left; from behind, on its right
    const drawingX = place.centre + (behind ? z : -z) * place.unitsPerCm;
    const drawingY = place.floor - y * place.unitsPerCm;
    const px = (behind ? HALF : 0) + (drawingX - left) * scale;
    const py = (drawingY - top) * scale;
    return [px / PAINT_SIZE, 1 - py / PAINT_SIZE];
}

/** The colours the drawings are painted in, as CSS colours. */
export interface PaintColors {
    readonly main: string;
    readonly supporting: string;
    readonly idle: string;
    readonly other: string;
    /** Between the muscles. */
    readonly between: string;
    /** The fine line round each muscle: see-through, darker than it. */
    readonly crease: string;
}

/**
 * Paints the body map's drawings of `figure` onto `canvas`: each muscle filled by how hard it
 * works, with a fine crease round it, and a darker colour between them.
 */
export function paintDrawings(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    figure: BodyFigure,
    colors: PaintColors,
    toneOf: (muscle: MuscleGroup | null) => 'main' | 'supporting' | 'idle' | 'other'
) {
    canvas.width = canvas.height = PAINT_SIZE;
    const context = canvas.getContext('2d') as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
    if (!context) {
        return;
    }
    context.fillStyle = colors.between;
    context.fillRect(0, 0, PAINT_SIZE, PAINT_SIZE);
    const model = BODY_MODELS[figure];
    for (const side of ['front', 'back'] as const) {
        const drawing = BODY_FIGURES[figure][side];
        const { x, y, scale } = fit(model[side]);
        context.save();
        context.translate(side === 'back' ? HALF : 0, 0);
        context.scale(scale, scale);
        context.translate(-x, -y);
        context.lineJoin = 'round';
        context.lineWidth = 3.5;
        context.strokeStyle = colors.crease;
        for (const shape of drawing.shapes) {
            context.fillStyle = colors[toneOf(shape.muscle)];
            for (const d of shape.paths) {
                const path = new Path2D(d);
                context.fill(path);
                context.stroke(path);
            }
        }
        context.restore();
    }
}

/** How far in from its edge a muscle rises to its full height, in the drawings' units. */
const RISE = 26;
/** How steep the muscles' sides look. */
const RELIEF = 1.9;
/** The relief's painting is smaller than the colours': it's all soft slopes. */
const RELIEF_SIZE = 512;

/**
 * Paints the drawings' muscles onto `canvas` as a normal map, each raised in a rounded swell
 * from its edges, so light falls on them as on muscles rather than on shapes printed on a tube.
 */
export function paintRelief(canvas: HTMLCanvasElement | OffscreenCanvas, figure: BodyFigure) {
    canvas.width = canvas.height = RELIEF_SIZE;
    const context = canvas.getContext('2d', { willReadFrequently: true }) as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
    if (!context) {
        return;
    }
    context.fillStyle = '#000';
    context.fillRect(0, 0, RELIEF_SIZE, RELIEF_SIZE);
    const shrink = RELIEF_SIZE / PAINT_SIZE;
    const steps = 12;
    for (const side of ['front', 'back'] as const) {
        const { x, y, scale } = fit(BODY_MODELS[figure][side]);
        for (const shape of BODY_FIGURES[figure][side].shapes) {
            for (const d of shape.paths) {
                const path = new Path2D(d);
                context.save();
                context.translate(side === 'back' ? RELIEF_SIZE / 2 : 0, 0);
                context.scale(scale * shrink, scale * shrink);
                context.translate(-x, -y);
                context.clip(path);
                context.lineJoin = 'round';
                context.fillStyle = '#fff';
                context.fill(path);
                // Lower and lower towards the edge, on a quarter circle
                for (let i = steps - 1; i >= 0; i--) {
                    const inwards = (i + 0.5) / steps;
                    const level = Math.round(255 * Math.sqrt(1 - (1 - inwards) ** 2));
                    context.strokeStyle = `rgb(${level} ${level} ${level})`;
                    context.lineWidth = (2 * RISE * (i + 1)) / steps;
                    context.stroke(path);
                }
                context.restore();
            }
        }
    }
    const picture = context.getImageData(0, 0, RELIEF_SIZE, RELIEF_SIZE);
    const { data } = picture;
    const drawn = new Float32Array(RELIEF_SIZE * RELIEF_SIZE);
    for (let i = 0; i < drawn.length; i++) {
        drawn[i] = data[i * 4] / 255;
    }
    const height = softened(softened(drawn, 1), RELIEF_SIZE);
    const last = RELIEF_SIZE - 1;
    for (let y = 0; y < RELIEF_SIZE; y++) {
        for (let x = 0; x < RELIEF_SIZE; x++) {
            const i = y * RELIEF_SIZE + x;
            const across = height[x < last ? i + 1 : i] - height[x > 0 ? i - 1 : i];
            const down =
                height[y < last ? i + RELIEF_SIZE : i] - height[y > 0 ? i - RELIEF_SIZE : i];
            const [nx, ny] = [-across * RELIEF, down * RELIEF];
            const size = Math.hypot(nx, ny, 1);
            data[i * 4] = 127.5 + (127.5 * nx) / size;
            data[i * 4 + 1] = 127.5 + (127.5 * ny) / size;
            data[i * 4 + 2] = 127.5 + 127.5 / size;
        }
    }
    context.putImageData(picture, 0, 0);
}

/** `heights` with each averaged with the two either side of it, `step` apart. */
function softened(heights: Float32Array, step: number) {
    const out = new Float32Array(heights.length);
    // The edges are bare, so they can stay as they are
    for (let i = 2 * step; i < heights.length - 2 * step; i++) {
        out[i] =
            (heights[i - 2 * step] +
                heights[i - step] +
                heights[i] +
                heights[i + step] +
                heights[i + 2 * step]) /
            5;
    }
    return out;
}

/** A ring round a part: its middle, its half width across and front to back, and which ways those are. */
interface Ring {
    readonly centre: Vec3;
    readonly across: Vec3;
    readonly ahead: Vec3;
    readonly half: number;
    /** How far it reaches forwards, and backwards if that's different. */
    readonly depth: number;
    readonly depthBack?: number;
    /** How much further it stands out, in front (`front`) or behind, `across` cm from its middle. */
    readonly bulge?: (across: number, front: boolean) => number;
}

/**
 * A part through `rings`, closed at each end, painted face by face: a face looking forwards
 * from the front drawing, one looking back from the back drawing. `paintPlace` moves a point
 * before it's looked up on the drawing (for a foot, made apart from where it's drawn).
 */
function tube(
    model: BodyModel,
    rings: readonly Ring[],
    paintPlace: (point: Vec3, behind: boolean) => Vec3 = (point) => point,
    ROUND = ROUND_PART
): BufferGeometry {
    const points: Vec3[] = [];
    /**
     * Where each point is painted from, front and back: the drawings wrapped round each part,
     * the front drawing's width spread evenly over the front half and the back's over the
     * back, so its sides don't smear the drawing's edge across them.
     */
    const relief: number[] = [];
    /** How much of each point is its own drawing's, the rest the other's, blending at the sides. */
    const own: number[] = [];
    const wrapped: { front: Vec3; back: Vec3 }[] = [];
    for (const ring of rings) {
        for (let j = 0; j < ROUND; j++) {
            const angle = (j / ROUND) * Math.PI * 2;
            // From the front (0) round to the side (±1) and on to the back (0 again)
            const round = Math.atan2(Math.sin(angle), Math.cos(angle)) / (Math.PI / 2);
            const front = round;
            const back = Math.sign(round) * Math.min(1, 2 - Math.abs(round));
            const reach = Math.max(ring.half - SEAM_INSET, ring.half * 0.7);
            wrapped.push({
                front: add3(
                    ring.centre,
                    scale3(ring.across, reach * Math.max(-1, Math.min(1, front)))
                ),
                back: add3(ring.centre, scale3(ring.across, reach * back)),
            });
            const ahead = Math.cos(angle) >= 0;
            // The muscles' relief fades out down the sides, where the two drawings meet
            relief.push(Math.min(1, Math.abs(Math.cos(angle)) * 1.6) ** 1.5);
            const off = Math.min(1, Math.abs(Math.cos(angle)) / BLEND);
            own.push(0.5 + 0.5 * off * off * (3 - 2 * off));
            const across = Math.sin(angle) * ring.half;
            const bulge = ring.bulge?.(across, ahead) ?? 0;
            points.push(
                add3(
                    ring.centre,
                    add3(
                        scale3(ring.across, across),
                        scale3(
                            ring.ahead,
                            Math.cos(angle) *
                                (ahead ? ring.depth : (ring.depthBack ?? ring.depth)) +
                                (ahead ? bulge : -bulge)
                        )
                    )
                )
            );
        }
    }
    const first = points.length;
    relief.push(0, 0);
    own.push(1, 1);
    points.push(rings[0].centre, rings[rings.length - 1].centre);
    wrapped.push(
        { front: rings[0].centre, back: rings[0].centre },
        { front: rings[rings.length - 1].centre, back: rings[rings.length - 1].centre }
    );
    const faces: [number, number, number][] = [];
    const at = (ring: number, j: number) => ring * ROUND + (j % ROUND);
    for (let i = 0; i < rings.length - 1; i++) {
        for (let j = 0; j < ROUND; j++) {
            faces.push(
                [at(i, j), at(i + 1, j), at(i + 1, j + 1)],
                [at(i, j), at(i + 1, j + 1), at(i, j + 1)]
            );
        }
    }
    const last = rings.length - 1;
    for (let j = 0; j < ROUND; j++) {
        faces.push([first, at(0, j), at(0, j + 1)], [first + 1, at(last, j + 1), at(last, j)]);
    }

    // Faces wound to face outwards: checked on the middle ring, as `across` and `ahead` may
    // make the rings run either way round
    const middle = Math.floor(rings.length / 2);
    const [a, b, c] = faces[middle * ROUND * 2].map((i) => points[i]);
    const outwards = sub3(a, rings[middle].centre);
    const flip = dot3(cross3(sub3(b, a), sub3(c, a)), outwards) < 0;

    // Smooth normals, each point's from the faces round it
    const smooth = new Float32Array(points.length * 3);
    for (const [i, j, k] of faces) {
        const [nx, ny, nz] = cross3(sub3(points[j], points[i]), sub3(points[k], points[i]));
        const way = flip ? -1 : 1;
        for (const n of [i, j, k]) {
            smooth[n * 3] += nx * way;
            smooth[n * 3 + 1] += ny * way;
            smooth[n * 3 + 2] += nz * way;
        }
    }

    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const others: number[] = [];
    const reliefs: number[] = [];
    const index: number[] = [];
    /** Each point as made so far, painted from in front and from behind: -1 if not yet. */
    const made = new Int32Array(points.length * 2).fill(-1);
    const vertex = (n: number, behind: boolean) => {
        const key = n * 2 + (behind ? 1 : 0);
        if (made[key] < 0) {
            made[key] = reliefs.length;
            const { front, back } = wrapped[n];
            position.push(...points[n]);
            const [nx, ny, nz] = [smooth[n * 3], smooth[n * 3 + 1], smooth[n * 3 + 2]];
            const size = Math.hypot(nx, ny, nz) || 1;
            normal.push(nx / size, ny / size, nz / size);
            uv.push(...paintAt(model, paintPlace(behind ? back : front, behind), behind));
            others.push(
                ...paintAt(model, paintPlace(behind ? front : back, !behind), !behind),
                own[n]
            );
            reliefs.push(relief[n]);
        }
        return made[key];
    };
    for (const [i, j, k] of faces) {
        // Which way the face looks along its part's front: from the front drawing, or the back
        const ring = rings[Math.min(rings.length - 1, Math.floor(Math.min(i, j, k) / ROUND))];
        const { centre, ahead } = ring;
        const behind =
            dot3(points[i], ahead) + dot3(points[j], ahead) + dot3(points[k], ahead) <
            3 * dot3(centre, ahead);
        index.push(vertex(i, behind), vertex(flip ? k : j, behind), vertex(flip ? j : k, behind));
    }
    const geometry = new BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setAttribute('other', new Float32BufferAttribute(others, 3));
    geometry.setAttribute('relief', new Float32BufferAttribute(reliefs, 1));
    return geometry;
}

const FORWARDS: Vec3 = [1, 0, 0];
const RIGHT: Vec3 = [0, 0, 1];

/** How deep each part is front to back, for its width across: the drawings only show its width. */
const DEPTH = {
    upperArm: 1,
    forearm: 0.85,
    thigh: 1.05,
    shin: 1,
} as const;
/** A joint at rest, on the figure's right (1) or left (-1). */
export const restJoint = (
    model: BodyModel,
    name: keyof BodyModel['joints'],
    side: 1 | -1
): Vec3 => {
    const [z, y] = model.joints[name];
    return [0, y, z * side];
};

/** The middle of the hand at rest, which the skeleton's hand is at. */
export const restHand = (model: BodyModel, side: 1 | -1): Vec3 => {
    const wrist = restJoint(model, 'wrist', side);
    return add3(wrist, scale3(sub3(restJoint(model, 'fingertip', side), wrist), 0.4));
};

/** How far a limb part rounds off beyond each end, in cm, into the part it joins. */
const ENDS = {
    upperArm: [2.5, 3.6],
    forearm: [3.6, 1],
    thigh: [2.5, 3],
    shin: [3, 1.5],
} as const;

/**
 * Where along each part, from joint to joint, its measured rows are used. An arm's stop at the
 * elbow, where both parts round off about the joint by about its own width: carried on past it,
 * each showed as a ball on the end of a sharply bent elbow.
 */
const USED = {
    upperArm: [-Infinity, 1],
    forearm: [0, 1],
    thigh: [-Infinity, Infinity],
    shin: [-Infinity, Infinity],
} as const;

const WHOLE = { wide: 1, front: 1, back: 1 };

/**
 * How much of a thigh's width and depth it has at `t` along it: its top is tucked inside the
 * hips, whose shape is the torso's, and comes out of them at the groin in front, and behind
 * only under the seat, so the glutes are one round piece with a fold below them.
 */
const hipJoin = (t: number) => ({
    wide: lookUp(HIP_JOIN.wide, t),
    front: lookUp(HIP_JOIN.front, t),
    back: lookUp(HIP_JOIN.back, t),
});
const HIP_JOIN = {
    wide: smoothed(
        [
            [-0.12, 0.55],
            [0.05, 0.66],
            [0.2, 0.86],
            [0.36, 1],
            [1, 1],
        ] as [number, number][],
        4
    ),
    front: smoothed(
        [
            [-0.12, 0.6],
            [0.05, 0.82],
            [0.2, 0.98],
            [0.3, 1],
            [1, 1],
        ] as [number, number][],
        4
    ),
    back: smoothed(
        [
            [-0.12, 0.3],
            [0.1, 0.4],
            [0.22, 0.66],
            [0.36, 1],
            [1, 1],
        ] as [number, number][],
        4
    ),
};

/** A limb part along a bone at rest, from the measured rows across it. */
function limbPart(
    model: BodyModel,
    part: 'upperArm' | 'forearm' | 'thigh' | 'shin',
    from: Vec3,
    to: Vec3,
    side: 1 | -1
) {
    const along = sub3(to, from);
    const long = length3(along);
    const way = normalize3(along);
    // Square to the bone in the drawing, to the figure's right for a bone going down
    const across: Vec3 = normalize3([0, way[2], -way[1]]);
    const [first, last] = USED[part];
    const rows = smoothed(model[part].rows, 3).filter(([t]) => t >= first && t <= last);
    const [startBy, endBy] = ENDS[part];
    const turns = [80, 62, 44, 26, 10].map((degrees) => (degrees * Math.PI) / 180);
    const end = (row: LimbRow, by: number, angle: number): LimbRow => [
        row[0] + (by * Math.sin(angle)) / long,
        row[1],
        row[2] * Math.cos(angle),
    ];
    return tube(
        model,
        [
            ...turns.map((angle) => end(rows[0], -startBy, angle)),
            ...rows,
            ...[...turns].reverse().map((angle) => end(rows[rows.length - 1], endBy, angle)),
        ].map(([t, offset, half]) => {
            const { wide, front, back } = part === 'thigh' ? hipJoin(t) : WHOLE;
            const round = Math.max(half, 0.6);
            return {
                centre: add3(add3(from, scale3(along, t)), scale3(across, offset * side)),
                across,
                ahead: FORWARDS,
                half: round * wide,
                depth: round * DEPTH[part] * front,
                depthBack: round * DEPTH[part] * back,
            };
        }),
        // The glutes are the torso's, so behind, a thigh starts with what's drawn below them
        ([x, y, z], behind) => {
            const below = model.levels.crotch - 8;
            return [x, part === 'thigh' && behind && y > below ? below + (y - below) * 0.1 : y, z];
        }
    );
}

/**
 * The torso at rest, from the measured rows across it: rounded off below the seat and at the
 * top, where the neck meets the shoulders, rather than ending flat.
 */
function torsoPart(model: BodyModel, figure: BodyFigure) {
    const { crotch, neckBase } = model.levels;
    const shape = TORSO_DEPTH[figure];
    // The male figure's is scaled to its size; the female's is measured in her own
    const size = figure === 'male' ? model.joints.shoulder[0] / 17.3 : 1;
    const up = (y: number) => (y - crotch) / (neckBase - crotch);
    const depths = (y: number) =>
        [lookUp(shape.front, up(y)) * size, lookUp(shape.back, up(y)) * size] as const;
    // The measured rows, top down, without the gap between the legs at the bottom
    const rows = smoothed(
        model.torso.filter(([, half]) => half > 3),
        1
    );
    const [topY, topHalf] = rows[0];
    const [bottomY, bottomHalf] = rows[rows.length - 1];
    const ring = (y: number, half: number, shrink = 1): Ring => {
        const [front, back] = depths(y);
        return {
            centre: [0, y, 0],
            across: RIGHT,
            ahead: FORWARDS,
            half: Math.max(half, 0.6),
            depth: Math.max(front * shrink, 0.6),
            depthBack: Math.max(back * shrink, 0.6),
            bulge: (across, ahead) =>
                moundsAt(ahead ? shape.frontMounds : shape.backMounds, up(y), across) * shrink,
        };
    };
    const round = (degrees: number) => (degrees * Math.PI) / 180;
    const torso = tube(model, [
        ...[75, 50, 25].map((degrees) =>
            ring(
                topY + 3 * Math.sin(round(degrees)),
                topHalf * Math.cos(round(degrees)),
                Math.cos(round(degrees))
            )
        ),
        ...rows.map(([y, half]) => ring(y, half)),
        ...[20, 40, 58, 74, 86].map((degrees) => {
            const shrink = Math.cos(round(degrees));
            return {
                ...ring(bottomY, bottomHalf * Math.sqrt(shrink), shrink),
                centre: [0, bottomY - 7 * size * Math.sin(round(degrees)), 0] as Vec3,
            };
        }),
    ]);
    // Between the legs it's higher than the seat either side
    const position = torso.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
        const [y, z] = [position.getY(i), position.getZ(i)];
        const low = Math.min(1, Math.max(0, (bottomY + 4 - y) / 9));
        position.setY(i, y + 3.5 * size * low * Math.exp(-((z / 3.2) ** 2)));
    }
    return torso;
}

/** A hand at rest, its palm forwards, open or `gripping`: see figure-hands.ts. */
function handPart(model: BodyModel, from: Vec3, to: Vec3, side: 1 | -1, gripping: boolean) {
    const along = normalize3(sub3(to, from));
    const out = scale3(normalize3([0, along[2], -along[1]]), side);
    const pieces = handPieces(from, along, FORWARDS, out, model.hand.length / 17.5, gripping);
    return merged(
        pieces.map(({ path, size, across }) =>
            tube(
                model,
                path.map((centre, i) => {
                    const way = normalize3(
                        sub3(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])
                    );
                    return {
                        centre,
                        across,
                        ahead: normalize3(cross3(way, across)),
                        half: size[i][0],
                        depth: size[i][1],
                    };
                }),
                () => plainPlace(model),
                12
            )
        )
    );
}

/** `pieces` as one, freeing them. */
function merged(pieces: BufferGeometry[]): BufferGeometry {
    const whole = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    return whole;
}

/** The neck at rest, going on up into the head, a little behind the middle as it is. */
function neckPart(model: BodyModel) {
    const [top, half] = model.neck[0];
    const rows = smoothed([[top + 5, half * 0.85], ...model.neck] as LevelRow[], 2);
    return tube(
        model,
        rows.map(([y, half]) => ({
            centre: [-1.2, y, 0] as Vec3,
            across: RIGHT,
            ahead: FORWARDS,
            half,
            depth: half,
        }))
    );
}

/** How far below the skeleton's ankle the sole is. */
export const ANKLE_HEIGHT = 5;

/** Each toe, from the big one: how far out from the foot's middle, where it ends, and its half width. */
const TOES = [
    [-2.7, 19.4, 1.35],
    [-0.7, 19, 0.95],
    [0.9, 18.2, 0.9],
    [2.4, 17, 0.85],
    [3.7, 15.6, 0.8],
] as const;

/**
 * A foot, made about its ankle (at the origin) pointing forwards, its sole `ANKLE_HEIGHT` below:
 * x towards the toes, y up, z to the figure's right. Painted from where the drawings have it.
 */
function footPart(model: BodyModel, side: 1 | -1) {
    const ankle = restJoint(model, 'ankle', side);
    const size = model.joints.ankle[1] > 12 ? 0.93 : 1;
    // On the drawings the feet are seen end on, below the ankles
    const painted = ([x, y, z]: Vec3): Vec3 => [
        x,
        Math.max(0, (y + ANKLE_HEIGHT) * (ankle[1] / ANKLE_HEIGHT) * 0.75),
        z + ankle[2],
    ];
    const upright: Pick<Ring, 'across' | 'ahead'> = { across: RIGHT, ahead: [0, 1, 0] };
    // From the heel to the ball: how far along, half its width, its height, and how far its
    // middle is out from the ankle's, the inside of a foot being the straighter
    const foot = tube(
        model,
        smoothed(
            [
                [-6.3, 0.5, 2.6, 0],
                [-6, 1.9, 4.6, 0],
                [-4.6, 3, 6.6, 0],
                [-1.5, 3.5, 8.6, 0],
                [2, 3.5, 8.6, 0.1],
                [5.5, 3.8, 6.8, 0.2],
                [9, 4.5, 4.9, 0.3],
                [12.5, 4.9, 3.5, 0.4],
                [14.5, 4.6, 2.6, 0.4],
                [15.6, 3.4, 1.4, 0.4],
            ] as [number, number, number, number][],
            2
        ).map(([x, half, height, out]) => ({
            ...upright,
            // The sole stays flat on the floor
            centre: [x * size, -ANKLE_HEIGHT + height / 2, out * side] as Vec3,
            half: half * size,
            depth: height / 2,
        })),
        painted
    );
    const toes = TOES.map(([out, end, half]) => {
        const from = 12;
        return tube(
            model,
            Array.from({ length: 7 }, (_, i) => {
                const t = i / 6;
                const tip = t > 0.7 ? Math.sqrt(Math.max(0.04, 1 - ((t - 0.7) / 0.3) ** 2)) : 1;
                const high = half * (1 - 0.15 * t) * tip;
                return {
                    ...upright,
                    centre: [
                        (from + (end - from) * t) * size,
                        -ANKLE_HEIGHT + half * (1 - 0.15 * t) + 0.5 * (1 - t),
                        out * side * (1 + 0.04 * t),
                    ] as Vec3,
                    half: half * tip,
                    depth: high,
                };
            }),
            () => plainPlace(model),
            10
        );
    });
    return merged([foot, ...toes]);
}

/**
 * The female figure's ponytail, as the body map draws her with: from the crown, back over the
 * head and down behind it, by the head's measured height, top down. Each point is how far
 * behind the head's middle line (cm), how far below its top, and the ponytail's half width there.
 */
const PONYTAIL = [
    [5, 2.5, 2.2],
    [8.2, 5, 3],
    [10.6, 9.5, 3.1],
    [11.6, 15, 2.9],
    [11.4, 20.5, 2.4],
    [10.5, 25, 1.7],
    [9.6, 28, 0.8],
] as const;

/** Where the drawings' hair is, on both, under the top of the head (in their units). */
const HAIR_IN_DRAWINGS = 40;

/** A place on the drawings that's all hair, for a piece they don't show: one plain colour. */
const plainPlace = (model: BodyModel): Vec3 => [
    0,
    (model.front.floor - HAIR_IN_DRAWINGS) / model.front.unitsPerCm,
    0,
];

/** The head, sculpted (head-shape.ts), with its ears and, for the female figure, her ponytail. */
function headPart(model: BodyModel, figure: BodyFigure) {
    const { chin, headTop } = model.levels;
    const size = (headTop - chin) / 21.7;
    // Her head's narrower, as she's drawn
    const wide = size * (figure === 'female' ? 0.86 : 0.98);
    const deep = figure === 'female' ? 0.92 * size : size;
    const steps = 40;
    const head = tube(
        model,
        Array.from({ length: steps + 1 }, (_, i): Ring => {
            // Closer together towards each end, to round it off
            const up = (1 + Math.cos((Math.PI * i) / steps)) / 2;
            return {
                centre: [0, chin + (headTop - chin) * up, 0],
                across: RIGHT,
                ahead: FORWARDS,
                half: headWidth(up) * wide,
                depth: headFront(up) * deep,
                depthBack: headBack(up) * deep,
                bulge: (across, front) => (front ? faceAt(up, across / wide) * deep : 0),
            };
        }),
        undefined,
        72
    );
    const ears = [1, -1].map((side) =>
        tube(
            model,
            Array.from({ length: 9 }, (_, i): Ring => {
                const t = -1 + i / 4;
                const round = Math.sqrt(Math.max(0.03, 1 - t * t));
                return {
                    centre: [
                        -0.8 * deep - 0.5 * t,
                        chin + (headTop - chin) * (0.485 - 0.125 * t),
                        side * 7.35 * wide,
                    ],
                    across: RIGHT,
                    ahead: FORWARDS,
                    half: (0.95 - 0.25 * t) * round * size,
                    depth: (1.75 - 0.45 * t) * round * size,
                };
            }),
            () => plainPlace(model),
            20
        )
    );
    if (figure !== 'female') {
        return merged([head, ...ears]);
    }
    const along = PONYTAIL.map(([back, down]) => [-back, headTop - down] as const);
    const ponytail = tube(
        model,
        PONYTAIL.map(([, , half], i) => {
            // Square to the ponytail, in the head's middle plane
            const [x0, y0] = along[Math.max(0, i - 1)];
            const [x1, y1] = along[Math.min(along.length - 1, i + 1)];
            return {
                centre: [along[i][0], along[i][1], 0] as Vec3,
                across: RIGHT,
                ahead: normalize3([y1 - y0, x0 - x1, 0]),
                half,
                depth: half * 0.85,
            };
        }),
        () => plainPlace(model)
    );
    return merged([head, ...ears, ponytail]);
}

/** Both hands, open or gripping, under `name`. */
function handsOf<Name extends string>(model: BodyModel, name: Name, gripping: boolean) {
    const hands = ([1, -1] as const).map((side) =>
        handPart(
            model,
            restJoint(model, 'wrist', side),
            restJoint(model, 'fingertip', side),
            side,
            gripping
        )
    );
    return { [name]: hands } as Record<Name, BufferGeometry[]>;
}

/** Every part of the body, at rest, for `figure`. Index 0 of a pair is the figure's right. */
export function buildBody(figure: BodyFigure) {
    const model = BODY_MODELS[figure];
    const sides = [1, -1] as const;
    return {
        model,
        torso: torsoPart(model, figure),
        neck: neckPart(model),
        head: headPart(model, figure),
        upperArms: sides.map((side) =>
            limbPart(
                model,
                'upperArm',
                restJoint(model, 'shoulder', side),
                restJoint(model, 'elbow', side),
                side
            )
        ),
        forearms: sides.map((side) =>
            limbPart(
                model,
                'forearm',
                restJoint(model, 'elbow', side),
                restJoint(model, 'wrist', side),
                side
            )
        ),
        ...handsOf(model, 'hands', false),
        ...handsOf(model, 'grips', true),
        thighs: sides.map((side) =>
            limbPart(
                model,
                'thigh',
                restJoint(model, 'hip', side),
                restJoint(model, 'knee', side),
                side
            )
        ),
        shins: sides.map((side) =>
            limbPart(
                model,
                'shin',
                restJoint(model, 'knee', side),
                restJoint(model, 'ankle', side),
                side
            )
        ),
        feet: sides.map((side) => footPart(model, side)),
    };
}

export type Body = ReturnType<typeof buildBody>;

const built = new Map<BodyFigure, Body>();

/**
 * The body for `figure`, built the first time it's asked for and kept, as it's the same for
 * every exercise: the next exercise's figure skips building it (about 270ms of a slow phone)
 * and, as the same renderer draws it, sending its parts to the GPU again. Its parts are shared,
 * so they're never changed or disposed of: a part to reshape is copied first, as the torso is.
 */
export function sharedBody(figure: BodyFigure): Body {
    let body = built.get(figure);
    if (!body) {
        body = buildBody(figure);
        built.set(figure, body);
    }
    return body;
}

/** A part's way of facing: its x (front) and y (along it) axes; z follows. */
export const frame = (y: Vec3, x: Vec3): [Vec3, Vec3, Vec3] => [x, y, cross3(x, y)];
