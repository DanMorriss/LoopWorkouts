import { toursSeenOf } from './tours-seen';

describe('toursSeenOf', () => {
    it('keeps the tours it knows, each once, and has no field for none', () => {
        expect(toursSeenOf(['tour-plan', 'tour', 'tour', 'from-a-newer-app', 7])).toEqual({
            toursSeen: ['tour', 'tour-plan'],
        });
        expect(toursSeenOf(['from-a-newer-app'])).toEqual({});
        expect(toursSeenOf('tour')).toEqual({});
        expect(toursSeenOf(undefined)).toEqual({});
    });
});
