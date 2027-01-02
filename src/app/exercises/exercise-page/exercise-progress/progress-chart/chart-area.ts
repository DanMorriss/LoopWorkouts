// The chart's drawing area, in SVG units: room on the left for the values, below for dates
export const WIDTH = 340;
export const HEIGHT = 180;
export const LEFT = 44;
export const RIGHT = WIDTH - 14;
export const TOP = 14;
export const BOTTOM = HEIGHT - 26;

/** One workout on the chart. */
export interface ChartPoint {
    entryId: string;
    at: number;
    title: string;
    /** In the unit shown, e.g. kg or lb, reps, or seconds. */
    value: number;
    text: string;
    spoken: string;
    x: number;
    y: number;
}

/** A line across the chart, at a round value. */
export interface ChartTick {
    y: number;
    label: string;
}

/** The dates along the chart's foot; the middle one only where it's another day. */
export interface ChartDates {
    start: number;
    middle: number | null;
    end: number;
    format: string;
}
