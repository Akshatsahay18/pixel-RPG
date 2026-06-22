export type EnemyType =
  | 'slime'
  | 'bat'
  | 'wolf'
  | 'goblin'
  | 'skeleton'
  | 'dark_mage'
  | 'boss_guardian';

export type ZoneId = 'town' | 'forest' | 'dungeon_entrance' | 'dungeon_interior' | 'boss_chamber';

export type Zone = {
  id: ZoneId;
  name: string;
  bounds: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
  spawnTable: EnemyType[];
  npcIds: string[];
  ambientLight: number;
  musicTrack: string;
};

export const ZONES = [
  {
    id: 'town',
    name: 'Town',
    bounds: { x: 0, y: 0, w: 24, h: 22 },
    spawnTable: [],
    npcIds: ['mayor', 'blacksmith', 'healer', 'merchant'],
    ambientLight: 1,
    musicTrack: 'town_theme',
  },
  {
    id: 'forest',
    name: 'Forest',
    bounds: { x: 0, y: 22, w: 44, h: 38 },
    spawnTable: ['slime', 'bat', 'wolf'],
    npcIds: ['forest_ranger'],
    ambientLight: 0.82,
    musicTrack: 'forest_theme',
  },
  {
    id: 'dungeon_entrance',
    name: 'Dungeon Entrance',
    bounds: { x: 44, y: 22, w: 18, h: 18 },
    spawnTable: ['goblin', 'bat'],
    npcIds: [],
    ambientLight: 0.55,
    musicTrack: 'dungeon_entrance',
  },
  {
    id: 'dungeon_interior',
    name: 'Dungeon Interior',
    bounds: { x: 44, y: 40, w: 26, h: 20 },
    spawnTable: ['goblin', 'skeleton', 'dark_mage'],
    npcIds: [],
    ambientLight: 0.32,
    musicTrack: 'dungeon_depths',
  },
  {
    id: 'boss_chamber',
    name: 'Boss Chamber',
    bounds: { x: 70, y: 40, w: 10, h: 20 },
    spawnTable: ['boss_guardian'],
    npcIds: [],
    ambientLight: 0.18,
    musicTrack: 'boss_theme',
  },
] as const satisfies readonly Zone[];

export type GameZone = (typeof ZONES)[number];

export function getZoneAt(tileX: number, tileY: number): GameZone | undefined {
  return ZONES.find((zone) => {
    const { x, y, w, h } = zone.bounds;

    return tileX >= x && tileX < x + w && tileY >= y && tileY < y + h;
  });
}
