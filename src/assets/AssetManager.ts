import { Assets as DataAssets } from '@pixi/assets';
import { Assets as PixiAssets, Rectangle, Texture } from 'pixi.js';
import {
  ASSET_GROUPS,
  CHARACTER_SPRITES,
  MONSTER_SPRITES,
  type AssetGroup,
  type CharacterSpriteName,
  type MonsterSpriteName,
  type SpriteName,
  type TileSpriteName,
  tileSpriteName,
} from './spriteNames';

const TILE_SIZE = 32;

const ATLAS_GROUPS = {
  [ASSET_GROUPS.characters]: {
    atlas: 'character_pack.json',
    image: 'character_pack.png',
    sprites: CHARACTER_SPRITES,
  },
  [ASSET_GROUPS.monsters]: {
    atlas: 'monster_pack.json',
    image: 'monster_pack.png',
    sprites: MONSTER_SPRITES,
  },
} as const;

const TILESET_GROUP = {
  image: 'rpg_tileset.png',
} as const;

type AtlasGroup = keyof typeof ATLAS_GROUPS;

type TexturePackerRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type TexturePackerFrame = {
  filename?: string;
  frame: TexturePackerRect;
  rotated?: boolean;
  trimmed?: boolean;
  spriteSourceSize?: TexturePackerRect;
  sourceSize?: {
    w: number;
    h: number;
  };
  pivot?: {
    x: number;
    y: number;
  };
};

type TexturePackerAtlas = {
  frames: Record<string, TexturePackerFrame> | TexturePackerFrame[];
  meta?: {
    image?: string;
    scale?: string | number;
  };
};

export class AssetManager {
  private readonly textures = new Map<string, Texture>();
  private readonly groupTextures = new Map<AssetGroup, Map<string, Texture>>();
  private initialized = false;

  constructor(private readonly basePath = '/assets') {}

  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await Promise.all([DataAssets.init({ basePath: this.basePath }), PixiAssets.init({ basePath: this.basePath })]);
    this.initialized = true;
  }

  async loadAll(): Promise<void> {
    await this.init();
    await Promise.all([this.loadAtlasGroup(ASSET_GROUPS.characters), this.loadAtlasGroup(ASSET_GROUPS.monsters)]);
    await this.loadTileset();
  }

  async loadGroup(group: AssetGroup): Promise<void> {
    await this.init();

    if (group === ASSET_GROUPS.tiles) {
      await this.loadTileset();
      return;
    }

    await this.loadAtlasGroup(group);
  }

  getTexture(name: SpriteName | string): Texture {
    const texture = this.textures.get(name);

    if (!texture) {
      throw new Error(`Texture "${name}" has not been loaded.`);
    }

    return texture;
  }

  getCharacterTexture(name: CharacterSpriteName | string): Texture {
    return this.getGroupTexture(ASSET_GROUPS.characters, name);
  }

  getMonsterTexture(name: MonsterSpriteName | string): Texture {
    return this.getGroupTexture(ASSET_GROUPS.monsters, name);
  }

  getTileTexture(nameOrIndex: TileSpriteName | number): Texture {
    const name = typeof nameOrIndex === 'number' ? tileSpriteName(nameOrIndex) : nameOrIndex;

    return this.getGroupTexture(ASSET_GROUPS.tiles, name);
  }

  hasTexture(name: SpriteName | string): boolean {
    return this.textures.has(name);
  }

  getTextureNames(group?: AssetGroup): string[] {
    if (!group) {
      return [...this.textures.keys()];
    }

    return [...(this.groupTextures.get(group)?.keys() ?? [])];
  }

  private async loadAtlasGroup(group: AtlasGroup): Promise<void> {
    if (this.groupTextures.has(group)) {
      return;
    }

    const config = ATLAS_GROUPS[group];
    const atlasPath = this.assetPath(config.atlas);
    const imagePath = this.assetPath(config.image);
    const atlas = await this.loadAtlasJson(atlasPath);
    const baseTexture = await this.loadBaseTexture(imagePath);

    this.assertAtlas(atlas, atlasPath);
    this.assertAtlasImage(atlas, config.image, atlasPath);

    const cache = new Map<string, Texture>();

    for (const [name, frame] of this.normalizeFrames(atlas.frames)) {
      const texture = this.createFrameTexture(baseTexture, name, frame);

      this.cacheTexture(cache, name, texture);
    }

    this.validateDeclaredSprites(group, config.sprites, cache);
    this.groupTextures.set(group, cache);
  }

  private async loadTileset(): Promise<void> {
    if (this.groupTextures.has(ASSET_GROUPS.tiles)) {
      return;
    }

    const baseTexture = await this.loadBaseTexture(this.assetPath(TILESET_GROUP.image));
    const columns = Math.floor(baseTexture.width / TILE_SIZE);
    const rows = Math.floor(baseTexture.height / TILE_SIZE);
    const cache = new Map<string, Texture>();

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        const index = y * columns + x;
        const name = tileSpriteName(index);
        const texture = new Texture({
          source: baseTexture.source,
          label: name,
          frame: new Rectangle(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE),
        });

        this.cacheTexture(cache, name, texture);
      }
    }

    this.groupTextures.set(ASSET_GROUPS.tiles, cache);
  }

  private async loadAtlasJson(path: string): Promise<TexturePackerAtlas> {
    const cached = DataAssets.cache.get<TexturePackerAtlas>(path);

    if (cached) {
      return cached;
    }

    const response = await fetch(path);

    if (!response.ok) {
      throw new Error(`Failed to load atlas JSON "${path}": ${response.status} ${response.statusText}`);
    }

    const atlas = (await response.json()) as TexturePackerAtlas;

    DataAssets.cache.set(path, atlas);
    return atlas;
  }

  private async loadBaseTexture(path: string): Promise<Texture> {
    const texture = await PixiAssets.load<Texture>(path);

    texture.source.scaleMode = 'nearest';
    return texture;
  }

  private createFrameTexture(baseTexture: Texture, name: string, frame: TexturePackerFrame): Texture {
    const sourceSize = frame.sourceSize ?? { w: frame.frame.w, h: frame.frame.h };
    const spriteSourceSize = frame.spriteSourceSize;

    return new Texture({
      source: baseTexture.source,
      label: name,
      frame: new Rectangle(frame.frame.x, frame.frame.y, frame.frame.w, frame.frame.h),
      orig: new Rectangle(0, 0, sourceSize.w, sourceSize.h),
      trim:
        frame.trimmed && spriteSourceSize
          ? new Rectangle(spriteSourceSize.x, spriteSourceSize.y, spriteSourceSize.w, spriteSourceSize.h)
          : undefined,
      defaultAnchor: frame.pivot,
      rotate: frame.rotated ? 2 : 0,
    });
  }

  private normalizeFrames(frames: TexturePackerAtlas['frames']): Array<[string, TexturePackerFrame]> {
    if (Array.isArray(frames)) {
      return frames.map((frame) => {
        if (!frame.filename) {
          throw new Error('TexturePacker frame array entries must include a filename.');
        }

        return [frame.filename, frame];
      });
    }

    return Object.entries(frames).map(([name, frame]) => [frame.filename ?? name, frame]);
  }

  private getGroupTexture(group: AssetGroup, name: string): Texture {
    const texture = this.groupTextures.get(group)?.get(name);

    if (!texture) {
      throw new Error(`Texture "${name}" has not been loaded in group "${group}".`);
    }

    return texture;
  }

  private cacheTexture(groupCache: Map<string, Texture>, name: string, texture: Texture): void {
    groupCache.set(name, texture);
    this.textures.set(name, texture);
  }

  private validateDeclaredSprites(
    group: AtlasGroup,
    sprites: Record<string, string>,
    cache: Map<string, Texture>,
  ): void {
    const missing = Object.values(sprites).filter((spriteName) => !cache.has(spriteName));

    if (missing.length > 0) {
      throw new Error(`Group "${group}" is missing declared sprite names: ${missing.join(', ')}`);
    }
  }

  private assertAtlas(atlas: TexturePackerAtlas, path: string): void {
    if (!atlas.frames || (Array.isArray(atlas.frames) && atlas.frames.length === 0)) {
      throw new Error(`Atlas "${path}" does not contain any TexturePacker frames.`);
    }
  }

  private assertAtlasImage(atlas: TexturePackerAtlas, expectedImage: string, path: string): void {
    if (!atlas.meta?.image) {
      return;
    }

    const actualImage = atlas.meta.image.split(/[\\/]/).pop();

    if (actualImage !== expectedImage) {
      throw new Error(`Atlas "${path}" references "${atlas.meta.image}", expected "${expectedImage}".`);
    }
  }

  private assetPath(fileName: string): string {
    return `${this.basePath.replace(/\/$/, '')}/${fileName}`;
  }
}

export const assetManager = new AssetManager();
