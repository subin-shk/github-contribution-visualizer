/** Curated starting points shown in the gallery. `params` uses the same query format as image URLs. */
export interface Preset {
  id: string;
  name: string;
  blurb: string;
  params: string;
}

export const GALLERY: Preset[] = [
  {
    id: 'classic-graph',
    name: 'Classic Graph',
    blurb: 'A clean line graph of the last 30 days.',
    params: 'style=graph&theme=night&range=30d&grid=1',
  },
  {
    id: 'first-snow',
    name: 'First Snow',
    blurb: 'The summit card with snow falling over your year.',
    params: 'style=mountains&look=modern&theme=night&palette=aurora&season=winter',
  },
  {
    id: 'summit-card',
    name: 'Summit Card',
    blurb: 'Daily ridge over a 4-week trend, snow on your best days, stats on top.',
    params: 'style=mountains&look=modern&theme=night&palette=aurora',
  },
  {
    id: 'grid-city',
    name: 'Grid City',
    blurb: 'Your GitHub grid as a night district, busiest tower pinned.',
    params: 'style=city&look=modern&theme=night&palette=aurora',
  },
  {
    id: 'aurora-peaks',
    name: 'Aurora Peaks',
    blurb: 'Night ranges with glowing ridgelines and snowcaps.',
    params: 'style=mountains&look=scenic&theme=night&palette=aurora&layers=4&glow=70',
  },
  {
    id: 'neon-district',
    name: 'Neon District',
    blurb: 'A synthwave skyline with lit windows and street lamps.',
    params: 'style=city&look=scenic&theme=night&palette=neon&windows=80&shape=towers',
  },
  {
    id: 'alpine-morning',
    name: 'Alpine Morning',
    blurb: 'Bright slopes, pine forests and drifting clouds.',
    params: 'style=mountains&look=scenic&theme=day&palette=verdant&forest=70&smooth=40',
  },
  {
    id: 'paper-city',
    name: 'Paper City',
    blurb: 'The modern city on light paper, last 30 days in a row.',
    params: 'style=city&look=modern&theme=day&palette=glacier&range=30d',
  },
  {
    id: 'maple-avenue',
    name: 'Maple Avenue',
    blurb: 'Your last 30 days as a sunny street with autumn leaves drifting by.',
    params: 'style=city&look=modern&theme=day&palette=ember&range=30d&season=autumn',
  },
  {
    id: 'harbor-noon',
    name: 'Harbor Noon',
    blurb: 'Sunlit blocks, parks and a hazy horizon.',
    params: 'style=city&look=scenic&theme=day&palette=glacier&shape=mixed&rot=-28',
  },
  {
    id: 'ember-dusk',
    name: 'Ember Dusk',
    blurb: 'Last-30-day sunset range with sharp peaks.',
    params: 'style=mountains&look=scenic&theme=night&palette=ember&range=30d&smooth=0&layers=3&forest=30',
  },
];
