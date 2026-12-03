export const PALETTE_IDS = ['aurora', 'glacier', 'ember', 'verdant', 'neon', 'mono'] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];

interface ModeColors {
  skyTop: string;
  skyBottom: string;
  /** Foreground land/mountain color and the farthest layer color. */
  landNear: string;
  landFar: string;
  /** Building facade tints. */
  buildings: string[];
  ground: string;
}

export interface Palette {
  id: PaletteId;
  label: string;
  accent: string;
  accent2: string;
  /** Lit-window colors at night. */
  windows: string[];
  day: ModeColors;
  night: ModeColors;
}

export const PALETTES: Record<PaletteId, Palette> = {
  aurora: {
    id: 'aurora',
    label: 'Aurora',
    accent: '#2dd4bf',
    accent2: '#a78bfa',
    windows: ['#fde68a', '#99f6e4', '#c4b5fd'],
    day: {
      skyTop: '#5fb4f0',
      skyBottom: '#d9f1ff',
      landNear: '#1f8a7a',
      landFar: '#7cc7c9',
      buildings: ['#e8eef7', '#cfe3f1', '#b9d6e8', '#f3e6d3'],
      ground: '#9aa9b8',
    },
    night: {
      skyTop: '#050a1c',
      skyBottom: '#16244d',
      landNear: '#0d2a45',
      landFar: '#24467a',
      buildings: ['#1b2a4e', '#22325c', '#2a2f5f', '#1c3550'],
      ground: '#0b1328',
    },
  },
  glacier: {
    id: 'glacier',
    label: 'Glacier',
    accent: '#38bdf8',
    accent2: '#e0f2fe',
    windows: ['#e0f2fe', '#bae6fd', '#fef9c3'],
    day: {
      skyTop: '#7cc4fa',
      skyBottom: '#f0f9ff',
      landNear: '#3b6e9e',
      landFar: '#a9cbe6',
      buildings: ['#f8fafc', '#e2ecf5', '#cbdcec', '#dbe7f3'],
      ground: '#a7b6c6',
    },
    night: {
      skyTop: '#040a17',
      skyBottom: '#13284a',
      landNear: '#102a4a',
      landFar: '#2c5585',
      buildings: ['#15284a', '#1c3358', '#1a2d4f', '#233c63'],
      ground: '#0a1426',
    },
  },
  ember: {
    id: 'ember',
    label: 'Ember',
    accent: '#fb923c',
    accent2: '#f472b6',
    windows: ['#fed7aa', '#fecdd3', '#fde68a'],
    day: {
      skyTop: '#f59e7b',
      skyBottom: '#ffe7c2',
      landNear: '#8a3b52',
      landFar: '#d88b8b',
      buildings: ['#fbe7d6', '#f6d3c2', '#efc2b3', '#f9e2c9'],
      ground: '#b9958d',
    },
    night: {
      skyTop: '#0d0618',
      skyBottom: '#3b1534',
      landNear: '#2a0f2c',
      landFar: '#5b2346',
      buildings: ['#2b1734', '#3a1c3b', '#2f1a40', '#41203f'],
      ground: '#140a1a',
    },
  },
  verdant: {
    id: 'verdant',
    label: 'Verdant',
    accent: '#4ade80',
    accent2: '#facc15',
    windows: ['#fef08a', '#bbf7d0', '#fde68a'],
    day: {
      skyTop: '#6ec3e8',
      skyBottom: '#e8f8ef',
      landNear: '#2f7d3f',
      landFar: '#94c99b',
      buildings: ['#f1efe6', '#e3e9d9', '#d6e2cf', '#efe3cf'],
      ground: '#9aa58f',
    },
    night: {
      skyTop: '#040d10',
      skyBottom: '#123128',
      landNear: '#0c2a1f',
      landFar: '#21503d',
      buildings: ['#15302a', '#1b3a31', '#203a2d', '#163329'],
      ground: '#08150f',
    },
  },
  neon: {
    id: 'neon',
    label: 'Neon',
    accent: '#e879f9',
    accent2: '#22d3ee',
    windows: ['#f0abfc', '#67e8f9', '#fde047'],
    day: {
      skyTop: '#8b7cf6',
      skyBottom: '#fbd3f2',
      landNear: '#5b2a86',
      landFar: '#b493d6',
      buildings: ['#f5ecff', '#e9dcff', '#ddd0fb', '#fde4f4'],
      ground: '#a59ab8',
    },
    night: {
      skyTop: '#07021a',
      skyBottom: '#2a0b4d',
      landNear: '#1d0a3d',
      landFar: '#43187a',
      buildings: ['#1f0f45', '#2a1257', '#1a1446', '#311452'],
      ground: '#0b0420',
    },
  },
  mono: {
    id: 'mono',
    label: 'Graphite',
    accent: '#e5e7eb',
    accent2: '#94a3b8',
    windows: ['#f8fafc', '#e2e8f0', '#fef3c7'],
    day: {
      skyTop: '#b8c2cc',
      skyBottom: '#f4f6f8',
      landNear: '#4b5563',
      landFar: '#aab2bd',
      buildings: ['#f3f4f6', '#e5e7eb', '#d1d5db', '#e8e6e1'],
      ground: '#9ca3af',
    },
    night: {
      skyTop: '#050608',
      skyBottom: '#1c212b',
      landNear: '#151a22',
      landFar: '#353d4b',
      buildings: ['#1f242e', '#262c38', '#2b313d', '#222833'],
      ground: '#0b0d11',
    },
  },
};
