import { BufferGeometry } from 'three';
import { BODY_MODELS } from '../../../models/body-model';
import { BODY_FIGURE_CHOICES, MuscleGroup } from '../../../models/exercise';
import { muscleTone } from '../../../models/exercise-motion';
import { dot3, normalize3, sub3, Vec3 } from '../../../models/exercise-skeleton';
import { buildBody, paintDrawings, paintRelief, PAINT_SIZE, restJoint } from './figure-body';

describe('buildBody', () => {
    it.each(BODY_FIGURE_CHOICES)(
        "makes the %s figure's every part, painted from within the drawings",
        (figure) => {
            const body = buildBody(figure);
            const parts = [
                body.torso,
                body.neck,
                body.head,
                ...body.upperArms,
                ...body.forearms,
                ...body.hands,
                ...body.grips,
                ...body.thighs,
                ...body.shins,
                ...body.feet,
            ];
            expect(parts).toHaveLength(17);
            for (const part of parts) {
                const uv = part.getAttribute('uv').array;
                const points = part.getAttribute('position').count;
                expect(points).toBeGreaterThan(100);
                // Each point has a place on both drawings and its own relief, to blend them
                expect(part.getAttribute('other').count).toBe(points);
                expect(part.getAttribute('relief').count).toBe(points);
                expect(Math.min(...uv)).toBeGreaterThanOrEqual(0);
                expect(Math.max(...uv)).toBeLessThanOrEqual(1);
            }
        }
    );

    it.each(BODY_FIGURE_CHOICES)(
        "stands the %s figure as the body map's: arms out, feet down",
        (figure) => {
            const model = BODY_MODELS[figure];
            const [shoulder, wrist, ankle] = (['shoulder', 'wrist', 'ankle'] as const).map(
                (joint) => restJoint(model, joint, 1)
            );

            // Its right hand hangs out to its right, below the shoulder; the left mirrors it
            expect(wrist[2]).toBeGreaterThan(shoulder[2]);
            expect(wrist[1]).toBeLessThan(shoulder[1]);
            expect(restJoint(model, 'wrist', -1)[2]).toBe(-wrist[2]);
            expect(ankle[1]).toBeLessThan(20);
            expect(model.levels.headTop).toBeGreaterThan(170);
        }
    );
});

describe("a figure's elbow", () => {
    it.each(BODY_FIGURE_CHOICES)(
        'is one round joint on the %s figure, however it bends',
        (figure) => {
            const body = buildBody(figure);
            const model = BODY_MODELS[figure];
            const elbow = restJoint(model, 'elbow', 1);
            /** How far `part` sticks out past the elbow, away from `from`: a ball on a bent arm. */
            const past = (part: BufferGeometry, from: Vec3) => {
                const way = normalize3(sub3(elbow, from));
                const points = part.getAttribute('position');
                return Math.max(
                    ...Array.from({ length: points.count }, (_, i) =>
                        dot3(sub3([points.getX(i), points.getY(i), points.getZ(i)], elbow), way)
                    )
                );
            };
            expect(past(body.upperArms[0], restJoint(model, 'shoulder', 1))).toBeLessThan(4);
            expect(past(body.forearms[0], restJoint(model, 'wrist', 1))).toBeLessThan(4);
        }
    );
});

describe('paintDrawings', () => {
    it("paints the body map's drawings, the exercise's main muscles in the main colour", () => {
        const canvas = document.createElement('canvas');
        const main: MuscleGroup[] = ['quads'];
        paintDrawings(
            canvas,
            'male',
            {
                main: 'rgb(255, 0, 0)',
                supporting: 'rgb(0, 255, 0)',
                idle: 'rgb(0, 0, 255)',
                other: 'rgb(255, 255, 0)',
                between: 'rgb(255, 255, 255)',
                crease: 'rgb(0, 0, 0)',
            },
            (muscle) => muscleTone(muscle, main, [])
        );

        expect(canvas.width).toBe(PAINT_SIZE);
        const pixels = canvas.getContext('2d')!.getImageData(0, 0, PAINT_SIZE, PAINT_SIZE).data;
        let red = 0;
        let blue = 0;
        for (let i = 0; i < pixels.length; i += 4 * 97) {
            if (pixels[i] === 255 && pixels[i + 1] === 0 && pixels[i + 2] === 0) {
                red++;
            }
            if (pixels[i] === 0 && pixels[i + 1] === 0 && pixels[i + 2] === 255) {
                blue++;
            }
        }
        // The quads, front only, are much less of the figure than its unworked muscles
        expect(red).toBeGreaterThan(50);
        expect(blue).toBeGreaterThan(red * 3);
    });
});

describe('paintRelief', () => {
    it("slopes the muscles' edges, and leaves the space round the figure flat", () => {
        const canvas = document.createElement('canvas');
        paintRelief(canvas, 'male');

        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        // As a normal map: 128, 128 faces straight out
        const slope = (i: number) => Math.hypot(data[i] - 128, data[i + 1] - 128);
        let steep = 0;
        for (let i = 0; i < data.length; i += 4) {
            steep += slope(i) > 20 ? 1 : 0;
        }
        expect(slope(0)).toBeLessThan(2);
        expect(steep).toBeGreaterThan(500);
    });
});
