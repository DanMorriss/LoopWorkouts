import { stretchSlide } from './stretch-slide';

describe('stretchSlide', () => {
    /** Each frame as drawn: its edges and thickness, from the transforms from where it ends. */
    function frames(from: DOMRect, to: DOMRect, velocity = 0) {
        return stretchSlide(from, to, velocity)!.keyframes.map(({ transform }) => {
            const [x, y, scaleX, scaleY] = String(transform)
                .match(/-?[\d.]+/g)!
                .map(Number);
            const across = /translate\([^,]*px/.test(String(transform));
            const [offset, along, thick] = across ? [x, scaleX, scaleY] : [y, scaleY, scaleX];
            const start = (across ? to.left : to.top) + offset;
            return { start, end: start + along * (across ? to.width : to.height), along, thick };
        });
    }
    const box = (x: number, y = 0) => new DOMRect(x, y, 20, 20);

    it('stretches as it sets off, then squashes as it lands, then is itself again', () => {
        const drawn = frames(box(0), box(24));
        const lengths = drawn.map((frame) => frame.along);
        const longest = lengths.indexOf(Math.max(...lengths));
        const shortest = lengths.indexOf(Math.min(...lengths));

        expect(lengths[0]).toBe(1);
        expect(lengths[longest]).toBeGreaterThan(1.1);
        expect(lengths[shortest]).toBeLessThan(0.95);
        expect(longest).toBeLessThan(shortest);
        expect(lengths.at(-1)).toBe(1);
        // Thinner while it's longer, and the other way round
        expect(drawn[longest].thick).toBeLessThan(1);
        expect(drawn[shortest].thick).toBeGreaterThan(1);
    });

    it('starts where it was and never goes past the end, either way', () => {
        const right = frames(box(0), box(24));
        expect(right[0].start).toBeCloseTo(0);
        expect(Math.max(...right.map((frame) => frame.end))).toBeLessThanOrEqual(44.01);

        const left = frames(box(24), box(0));
        expect(left[0].start).toBeCloseTo(24);
        expect(Math.min(...left.map((frame) => frame.start))).toBeGreaterThanOrEqual(-0.01);
    });

    it('stays within the end however hard it was thrown', () => {
        const thrown = frames(box(10), box(24), 3000);
        expect(Math.max(...thrown.map((frame) => frame.end))).toBeLessThanOrEqual(44.01);
    });

    it('goes down a list as it does along a row', () => {
        const down = frames(box(0, 0), box(0, 24));
        expect(down.map((frame) => frame.along)).toEqual(
            frames(box(0), box(24)).map((frame) => frame.along)
        );
    });

    it('barely bulges sideways when it is wide and going down', () => {
        const wide = frames(new DOMRect(0, 0, 300, 60), new DOMRect(0, 64, 300, 60));
        // Within the 3px round a picker's highlight
        expect(Math.max(...wide.map((frame) => (frame.thick - 1) * 150))).toBeLessThan(3);
    });

    it('is nothing when it is already there', () => {
        expect(stretchSlide(box(5), box(5))).toBeNull();
    });
});
