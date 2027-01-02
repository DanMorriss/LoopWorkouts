// The cool-down after the page's workout (index.html, `.cool`): a figure turns once to show what
// was worked, then does each stretch as its row comes in, moved only by the scroll, so there's
// nothing to pause. Only with the scenes (sales.js); without them it's the list.
(function () {
    // What routineStretches() (src/app/models/stretch-routine.ts) gives after the workout
    const STRETCHES = [
        { shows: 'doorway-chest-stretch' },
        { shows: 'cross-body-shoulder-stretch' },
        { shows: 'cobra-stretch' },
        { shows: 'pigeon-stretch' },
        { shows: 'downward-dog' },
    ];
    const WORKED = { shows: 'worked' };
    /** How much of the scroll goes on what was worked, and where the last stretch ends. */
    const [TURNING, DONE] = [0.3, 0.92];
    /** How far a stretch turns while it's shown, in degrees, and how long its pose moves for. */
    const [TURN, MOVES] = [70, 4000];

    const cool = document.getElementById('cool');
    if (!scenes || !cool) {
        return;
    }
    const canvas = document.getElementById('cool-figure');
    const rows = [...cool.querySelectorAll('.cool__list li')];
    figures.run(cool, (_, share) => {
        const along = ((share - TURNING) / (DONE - TURNING)) * STRETCHES.length;
        const at = Math.min(Math.floor(along), STRETCHES.length - 1);
        rows.forEach((row, i) => row.classList.toggle('cool__now', i === at));
        if (at < 0) {
            canvas.style.opacity = '1';
            const yaw = figures.eased(share, 0, TURNING) * 360;
            figures.draw(canvas, { ...WORKED, next: STRETCHES[0].shows, moved: 0, yaw });
            return;
        }
        const into = Math.min(along - at, 1);
        canvas.style.opacity = String(figures.eased(into, 0, 0.25).toFixed(3));
        figures.draw(canvas, {
            ...STRETCHES[at],
            next: STRETCHES[at + 1]?.shows,
            moved: into * MOVES,
            yaw: (into - 0.5) * TURN,
        });
    });
})();
