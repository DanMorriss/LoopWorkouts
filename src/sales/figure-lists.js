// The lists whose exercises a figure does, each as its row comes in (index.html): the swaps for
// one of the workout's exercises (`.swap`), and the cool-down after it (`.cool`). Moved only by
// the scroll, so there's nothing to pause. Only with the scenes (sales.js); without them they're
// lists. What a canvas or a row shows is its `data-shows`, in the page.
(function () {
    /** How much of the scroll goes on what comes before the list, and where the last row ends. */
    const [TURNING, DONE] = [0.3, 0.92];
    /** How far each row's figure turns while it's shown, in degrees, and how long it moves for. */
    const [TURN, MOVES] = [70, 4000];

    /**
     * Has the figure turn once, doing what its canvas starts with, then do each row's.
     * `facing` is how far round it's turned for the rows, to have their muscles in view.
     */
    function run(name, facing) {
        const section = document.getElementById(name);
        const canvas = document.getElementById(`${name}-figure`);
        const first = canvas.dataset.first;
        const rows = [...section.querySelectorAll('li[data-shows]')];
        const shows = rows.map((row) => row.dataset.shows);
        figures.run(section, (_, share) => {
            const along = ((share - TURNING) / (DONE - TURNING)) * rows.length;
            const at = Math.min(Math.floor(along), rows.length - 1);
            rows.forEach((row, i) => row.classList.toggle('now', i === at));
            if (at < 0) {
                canvas.style.opacity = '1';
                const turned = figures.eased(share, 0, TURNING);
                figures.draw(canvas, {
                    shows: first,
                    next: shows[0],
                    moved: turned * MOVES,
                    yaw: facing + turned * 360,
                });
                return;
            }
            const into = Math.min(along - at, 1);
            canvas.style.opacity = String(figures.eased(into, 0, 0.25).toFixed(3));
            figures.draw(canvas, {
                shows: shows[at],
                next: shows[at + 1],
                moved: into * MOVES,
                yaw: facing + (into - 0.5) * TURN,
            });
        });
    }

    if (scenes) {
        run('swap', 130);
        run('cool', 0);
    }
})();
