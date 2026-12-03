export type V2 = readonly [number, number];

/** A region of the image that corresponds to one day, used by the interactive preview. */
export interface HitTarget {
  index: number;
  date: string;
  count: number;
  /** Screen-space polygon in SVG user units. */
  polygon: V2[];
}

export interface RenderResult {
  svg: string;
  /** Hover regions, nearest first. */
  targets: HitTarget[];
  width: number;
  height: number;
}
