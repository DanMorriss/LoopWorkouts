/** How far down the screen the bars over the page's bottom start, or its bottom without any. */
export function barsTop(): number {
    const bars = document.querySelector('.bottom-bars')?.getBoundingClientRect();
    return bars && bars.height > 0 ? bars.top : window.innerHeight;
}
