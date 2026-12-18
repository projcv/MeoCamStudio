/**
 * Curated pack color palettes for Méo Cam 3D Studio.
 * Each pack defines warm/cool key-fill contrast, background horizon, and prop materials.
 */

export interface PackPalette {
  readonly id: string;
  readonly name: string;
  readonly skyTop: string;
  readonly fogColor: string;
  readonly floorBase: string;
  readonly wallPrimary: string;
  readonly wallAccent: string;
  readonly woodDark: string;
  readonly woodWarm: string;
  readonly foliage: string;
  readonly lampGlow: string;
  readonly keyLightColor: string;
  readonly keyLightIntensity: number;
  readonly hemiSkyColor: string;
  readonly hemiGroundColor: string;
  readonly hemiIntensity: number;
  readonly rimLightColor: string;
  readonly rimLightIntensity: number;
}

export const PACK_PALETTES = {
  storytelling_night: {
    id: 'storytelling_night',
    name: 'Kể chuyện — Đêm đèn dầu',
    skyTop: '#161b2e',
    fogColor: '#1b2033',
    floorBase: '#4d4137',
    wallPrimary: '#5e5043',
    wallAccent: '#3d332c',
    woodDark: '#473022',
    woodWarm: '#7c5338',
    foliage: '#2f4b37',
    lampGlow: '#ffb347',
    keyLightColor: '#ffca85',
    keyLightIntensity: 2.1,
    hemiSkyColor: '#5c75a6',
    hemiGroundColor: '#2c221d',
    hemiIntensity: 0.85,
    rimLightColor: '#8eb6ff',
    rimLightIntensity: 1.15,
  },
  storytelling_dusk: {
    id: 'storytelling_dusk',
    name: 'Kể chuyện — Sân làng chiều tà',
    skyTop: '#564761',
    fogColor: '#6d5762',
    floorBase: '#876b51',
    wallPrimary: '#c6a982',
    wallAccent: '#8e6f52',
    woodDark: '#573a27',
    woodWarm: '#956642',
    foliage: '#466844',
    lampGlow: '#ffd166',
    keyLightColor: '#ffba75',
    keyLightIntensity: 2.25,
    hemiSkyColor: '#98a6cf',
    hemiGroundColor: '#4c382a',
    hemiIntensity: 0.95,
    rimLightColor: '#ffe0a3',
    rimLightIntensity: 1.05,
  },
  storytelling_study: {
    id: 'storytelling_study',
    name: 'Kể chuyện — Phòng đọc xưa',
    skyTop: '#24211e',
    fogColor: '#2a2520',
    floorBase: '#634935',
    wallPrimary: '#b89f7d',
    wallAccent: '#705842',
    woodDark: '#4a301f',
    woodWarm: '#8c5d3a',
    foliage: '#3f5f42',
    lampGlow: '#ffc966',
    keyLightColor: '#ffd494',
    keyLightIntensity: 2.0,
    hemiSkyColor: '#7b87a8',
    hemiGroundColor: '#3d2d22',
    hemiIntensity: 0.88,
    rimLightColor: '#b7d0ff',
    rimLightIntensity: 0.9,
  },
  explainer_studio: {
    id: 'explainer_studio',
    name: 'Giải thích — Studio sáng sạch',
    skyTop: '#273447',
    fogColor: '#2e3c50',
    floorBase: '#5d6c7e',
    wallPrimary: '#d9e0e8',
    wallAccent: '#46586e',
    woodDark: '#4d5d70',
    woodWarm: '#7a8ea6',
    foliage: '#4a9b7f',
    lampGlow: '#ffd84a',
    keyLightColor: '#fff5e4',
    keyLightIntensity: 2.2,
    hemiSkyColor: '#a8c6ed',
    hemiGroundColor: '#3c4554',
    hemiIntensity: 1.0,
    rimLightColor: '#ffd84a',
    rimLightIntensity: 0.95,
  },
} as const satisfies Record<string, PackPalette>;

export type PackPaletteId = keyof typeof PACK_PALETTES;
