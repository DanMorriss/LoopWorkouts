import { suggestionReasons } from './suggestion-reasons';

describe('suggestionReasons (PRG-9)', () => {
    const untrained = () => false;

    it('names up to three muscles, and whether any has been trained', () => {
        const push = { title: 'Push', muscles: ['chest', 'triceps', 'quads', 'calves'] as const };
        expect(suggestionReasons([push], untrained)).toEqual([
            "It works your Chest, Triceps and Quads, which you haven't trained in the last 7 days",
        ]);
        expect(suggestionReasons([push], (muscle) => muscle === 'quads')).toEqual([
            "It works your Chest, Triceps and Quads, which you've trained least in the last 7 days",
        ]);
    });

    it('leaves reasons that already differ as they are', () => {
        const reasons = suggestionReasons(
            [
                { title: 'Push', muscles: ['chest'] },
                { title: 'Legs', muscles: ['quads'] },
            ],
            untrained
        );
        expect(reasons[1]).toBe(
            "It works your Quads, which you haven't trained in the last 7 days"
        );
    });

    it('says how one that would repeat a reason differs from the last given it', () => {
        const reasons = suggestionReasons(
            [
                { title: 'A', muscles: ['calves', 'chest', 'quads'] },
                { title: 'B', muscles: ['calves', 'chest', 'quads', 'triceps'] },
                { title: 'C', muscles: ['calves', 'chest', 'quads'] },
                { title: 'D', muscles: ['calves', 'chest', 'quads'] },
            ],
            untrained
        );
        expect(reasons.slice(1)).toEqual([
            'Like A, it works your Calves, Chest and Quads, with more for your Triceps',
            'Like B, it works your Calves, Chest and Quads, with less for your Triceps',
            'It works the same main muscles as C',
        ]);
    });

    it('points to one with no title as the one before', () => {
        const same = { title: ' ', muscles: ['chest'] as const };
        expect(suggestionReasons([same, same], untrained)[1]).toBe(
            'It works the same main muscles as the one before'
        );
    });
});
