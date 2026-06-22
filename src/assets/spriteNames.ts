export const ASSET_GROUPS = {
  characters: 'characters',
  monsters: 'monsters',
  tiles: 'tiles',
} as const;

export type AssetGroup = (typeof ASSET_GROUPS)[keyof typeof ASSET_GROUPS];

export const CHARACTER_SPRITES = {
  // Add TexturePacker frame names from character_pack.json here.
  // Example: HERO_IDLE_0: 'hero/idle_0.png',
} as const satisfies Record<string, string>;

export const MONSTER_SPRITES = {
  // Add TexturePacker frame names from monster_pack.json here.
  // Example: SLIME_IDLE_0: 'slime/idle_0.png',
} as const satisfies Record<string, string>;

export const TILE_SPRITES = {
  // Tiles are generated at runtime as tile_0000, tile_0001, ...
  FIRST: 'tile_0000',
} as const satisfies Record<string, string>;

export const SPRITES = {
  [ASSET_GROUPS.characters]: CHARACTER_SPRITES,
  [ASSET_GROUPS.monsters]: MONSTER_SPRITES,
  [ASSET_GROUPS.tiles]: TILE_SPRITES,
} as const;

type Values<T extends Record<string, string>> = T[keyof T];

export type CharacterSpriteName = Values<typeof CHARACTER_SPRITES>;
export type MonsterSpriteName = Values<typeof MONSTER_SPRITES>;
export type TileSpriteName = `tile_${string}`;
export type SpriteName = CharacterSpriteName | MonsterSpriteName | TileSpriteName;

export const tileSpriteName = (tileIndex: number): TileSpriteName => {
  if (!Number.isInteger(tileIndex) || tileIndex < 0) {
    throw new Error(`Tile index must be a non-negative integer. Received: ${tileIndex}`);
  }

  return `tile_${tileIndex.toString().padStart(4, '0')}`;
};
