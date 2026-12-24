import { BoxGeometry, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { addReach, fitted, LOOKING_DOWN, Turned } from './figure-fit';

describe('fitted', () => {
    /** The furthest out of the picture any corner of a box gets as it's turned: 1 is its edge. */
    const furthestOut = (size: [number, number, number], aspect: number) => {
        const [width, height, depth] = size;
        const box = new Mesh(new BoxGeometry(...size));
        box.position.y = height / 2;
        const scene = new Scene().add(box);
        const turned: Turned = new Map();
        addReach(turned, scene, [0, 0], []);
        const camera = new PerspectiveCamera(28, aspect, 1, 10000);
        const { y, distance } = fitted(turned, aspect, Math.tan((14 * Math.PI) / 180));
        let furthest = 0;
        for (let degrees = 0; degrees < 360; degrees += 15) {
            const round = (degrees * Math.PI) / 180;
            camera.position.set(
                Math.cos(round) * Math.cos(LOOKING_DOWN) * distance,
                y + Math.sin(LOOKING_DOWN) * distance,
                Math.sin(round) * Math.cos(LOOKING_DOWN) * distance
            );
            camera.lookAt(0, y, 0);
            camera.updateMatrixWorld();
            for (const x of [-1, 1]) {
                for (const up of [0, height]) {
                    for (const z of [-1, 1]) {
                        const at = new Vector3((x * width) / 2, up, (z * depth) / 2);
                        at.project(camera);
                        furthest = Math.max(furthest, Math.abs(at.x), Math.abs(at.y));
                    }
                }
            }
        }
        return furthest;
    };

    it.each([
        ['low and wide, as a push-up', [170, 56, 50], 2],
        ['tall and narrow, as a press', [60, 220, 60], 0.8],
    ] as const)(
        'fills the picture from every side, with nothing cut off: %s',
        (_, size, aspect) => {
            const furthest = furthestOut([...size], aspect);
            expect(furthest).toBeLessThan(1);
            expect(furthest).toBeGreaterThan(0.85);
        }
    );
});
