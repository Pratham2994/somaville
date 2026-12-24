export const ORGAN_IDS = [
  'brain',
  'lungs',
  'heart',
  'liver',
  'stomach',
  'pancreas',
  'gut',
  'colon',
  'kidneys',
  'bladder',
  'muscle',
  'marrow',
  'immune',
  'skin',
] as const;

export type OrganId = (typeof ORGAN_IDS)[number];

export interface Spot {
  pos: [number, number, number];
  size: [number, number, number];
  side: 'left' | 'right';
  // Where the label line touches, when the centre of the organ is not a clear spot.
  anchor?: [number, number, number];
}

// Body units: 1 unit is about 10 cm. Height runs y -9.55 to 9.0, the front faces +z, the glass shell is 3 deep (z -1.5 to 1.5).
// x is screen-right. The body's own right side (liver) sits on screen-left, as in an anatomy chart.
export const SPOTS: Record<OrganId, Spot> = {
  brain: { pos: [0, 7.6, 0], size: [2.3, 1.9, 2.0], side: 'right' },
  lungs: { pos: [0, 3.1, 0.1], size: [4.1, 2.3, 1.6], side: 'left', anchor: [-1.3, 3.2, 0.7] },
  heart: { pos: [0.55, 2.6, 0.3], size: [1.5, 1.8, 1.3], side: 'right' },
  liver: { pos: [-1.2, 0.55, 0.1], size: [2.8, 1.5, 1.5], side: 'left' },
  stomach: { pos: [1.15, 0.5, 0.3], size: [1.5, 1.6, 1.2], side: 'right' },
  pancreas: { pos: [0.2, -0.15, -0.2], size: [2.2, 0.5, 0.6], side: 'right' },
  gut: { pos: [0, -1.65, 0.25], size: [2.8, 1.8, 1.3], side: 'right', anchor: [0.5, -1.7, 0.8] },
  colon: { pos: [0, -1.45, 0.1], size: [3.8, 2.4, 1.5], side: 'left', anchor: [-1.76, -1.3, 0.25] },
  kidneys: { pos: [0, -0.2, -0.85], size: [3.0, 1.0, 0.8], side: 'left', anchor: [-1.05, -0.3, -0.6] },
  bladder: { pos: [0, -3.0, 0.2], size: [0.9, 0.9, 0.9], side: 'left' },
  muscle: { pos: [1.8, -4.8, 0], size: [9.0, 9.0, 1.4], side: 'right', anchor: [2.2, -4.9, 0.4] },
  marrow: { pos: [-1.55, -5.2, 0], size: [0.6, 3.2, 0.6], side: 'left', anchor: [-1.55, -4.8, 0] },
  immune: { pos: [0, 3.2, 0.2], size: [6.0, 8.0, 1.6], side: 'right', anchor: [2.9, 3.34, 0.1] },
  skin: { pos: [0, 0, 0], size: [10.6, 18.5, 3], side: 'right', anchor: [4.75, -0.2, 1.3] },
};

// Right half of the glass body outline (x >= 0), clockwise from the top of the head to the crotch. Mirror it for the left half.
export const BODY_OUTLINE: [number, number][] = [
  [0, 9.0], [0.75, 8.92], [1.2, 8.45], [1.38, 7.7], [1.25, 6.95], [0.95, 6.35], [0.72, 6.0], [0.72, 5.55],
  [1.6, 5.35], [2.7, 5.05], [3.5, 4.65], [3.95, 4.0],
  [4.25, 2.8], [4.55, 1.2], [4.8, -0.4], [5.05, -1.9], [5.3, -3.0], [5.25, -3.45], [4.85, -3.5], [4.55, -2.5],
  [4.2, -1.0], [3.85, 0.6], [3.45, 2.2], [3.05, 3.2],
  [2.8, 2.2], [2.45, 0.8], [2.4, -0.4], [2.65, -1.7], [2.85, -2.8],
  [2.95, -4.4], [2.65, -6.6], [2.45, -8.5], [2.7, -9.2], [2.5, -9.55], [0.95, -9.55], [0.95, -9.1],
  [1.05, -6.8], [0.95, -4.2], [0.5, -3.0], [0, -2.75],
];

// Heart ports for the blood network, in body units. Vessels attach here.
export const HEART_PORTS = {
  aortaRoot: [0.6, 3.35, 0.25],
  venaCavaTop: [-0.35, 3.45, 0.2],
  venaCavaBottom: [-0.3, 1.8, 0.2],
  toLungs: [0.15, 3.3, 0.45],
  fromLungs: [0.95, 3.1, 0.05],
} as const;

export const PALETTE = {
  ink: 0x06131b,
  window: 0xffb347,
  artery: 0xff6a55,
  vein: 0x38b6d6,
  white: 0xf3f0e6,
  virus: 0xc6ff4a,
  tint: {
    brain: 0xb9a9d6,
    lungs: 0x6ec7c0,
    heart: 0xe0453a,
    liver: 0xb5652f,
    stomach: 0xd8c24a,
    pancreas: 0xe6b45c,
    gut: 0xe79a7c,
    colon: 0xb98458,
    kidneys: 0x9c4a5e,
    bladder: 0xe9d27a,
    muscle: 0xe0603a,
    marrow: 0xe9e2cf,
    immune: 0x9be37a,
    skin: 0x9fd8e8,
  } satisfies Record<OrganId, number>,
} as const;
