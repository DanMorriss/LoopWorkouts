import { routes } from '../app.routes';
import { allTopics, answerParts, HELP_SECTIONS, MOST_ASKED, searchTopics } from './help-topics';

describe('HELP_SECTIONS (NAV-7)', () => {
    it('has unique ids, in kebab case, for sections and topics', () => {
        const ids = allTopics().map(({ topic }) => topic.id);
        expect(new Set(ids).size).toBe(ids.length);
        ids.forEach((id) => expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
        const sections = HELP_SECTIONS.map((section) => section.id);
        expect(new Set(sections).size).toBe(sections.length);
    });

    it('starts with what matters most: your data, then sound, then planning', () => {
        expect(HELP_SECTIONS.slice(0, 3).map((section) => section.title)).toEqual([
            'Your data',
            'Sound and the screen',
            'Planning your week',
        ]);
    });

    it.each(allTopics().map(({ topic }) => [topic.question, topic] as const))(
        '%s has a short answer, and a link only to a page there is',
        (_question, topic) => {
            expect(topic.answer.length).toBeGreaterThan(0);
            expect(topic.answer.length).toBeLessThanOrEqual(3);
            topic.answer.forEach((paragraph) => expect(paragraph.length).toBeLessThanOrEqual(260));
            if (topic.link) {
                const path = topic.link.url.slice(1);
                expect(
                    routes.some((route) => route.path === path),
                    topic.link.url
                ).toBe(true);
            }
        }
    );

    it('asks most about sound, a locked phone, losing workouts and ending early', () => {
        const ids = allTopics().map(({ topic }) => topic.id);
        expect(MOST_ASKED).toEqual(['no-sound', 'locked-phone', 'lose-workouts', 'end-early']);
        MOST_ASKED.forEach((id) => expect(ids).toContain(id));
    });

    it('has a line for each tab, and where the plan and Settings are', () => {
        const where = HELP_SECTIONS.find((section) => section.id === 'where')!;
        expect(where.topics.map((topic) => topic.question)).toEqual([
            'Today',
            'Workouts',
            'Exercises',
            'Progress',
            'You',
            'The plan',
            'Settings',
        ]);
    });
});

describe('searchTopics', () => {
    const questions = (query: string) => searchTopics(query).map(({ topic }) => topic.question);

    it('finds every word, in any order, in the question or answer, ignoring case', () => {
        expect(questions('IPHONE vibrate')).toEqual(["Why doesn't my iPhone vibrate?"]);
        expect(questions('vibrate iphone')).toEqual(["Why doesn't my iPhone vibrate?"]);
        expect(questions('backup')).toContain(
            'How do I back up my data, or move it to another device?'
        );
    });

    it('finds everything with nothing typed, or only filler, and nothing for nonsense', () => {
        expect(searchTopics('  ')).toHaveLength(allTopics().length);
        expect(searchTopics('why the')).toHaveLength(allTopics().length);
        expect(searchTopics('zzqx')).toEqual([]);
    });

    it('leaves out filler, and puts the best match first', () => {
        expect(questions("why didn't the beeps sound")[0]).toBe('Why is there no sound?');
        expect(questions('no sound')[0]).toBe('Why is there no sound?');
    });

    it("finds a word's other forms, other words for it, and the start of a longer one", () => {
        expect(questions('exported')[0]).toBe(
            'How do I back up my data, or move it to another device?'
        );
        expect(questions('beep')).toContain('Why is there no sound?');
        expect(questions('emom')).toContain('How is a time-limit workout scored?');
        expect(questions('stopped')).toContain('How do I end a workout early?');
        expect(questions('back')).toContain(
            'How do I back up my data, or move it to another device?'
        );
    });

    it('keeps only the topics with the most of the words', () => {
        const found = questions('iphone vibrate');
        expect(found).toEqual(["Why doesn't my iPhone vibrate?"]);
    });
});

describe('answerParts', () => {
    it('cuts a paragraph into its words and the labels between pairs of asterisks', () => {
        expect(answerParts('Press **Done**, then **Next**.')).toEqual([
            { text: 'Press ', label: false },
            { text: 'Done', label: true },
            { text: ', then ', label: false },
            { text: 'Next', label: true },
            { text: '.', label: false },
        ]);
    });
});
