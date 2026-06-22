import { Container, Sprite } from 'pixi.js';
import { assetManager, type AssetManager } from './assets/AssetManager';
import { ASSET_GROUPS } from './assets/spriteNames';

const TILE_SIZE = 32;
const TILED_FLIP_MASK = 0x0fffffff;

type TileLayerName = 'ground' | 'decoration' | 'collision';

type TiledTileset = {
  firstgid: number;
  name?: string;
  source?: string;
};

export type TiledLayer = {
  id?: number;
  name: string;
  type: string;
  width?: number;
  height?: number;
  visible?: boolean;
  opacity?: number;
  data?: number[] | string;
  chunks?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    data: number[] | string;
  }>;
};

export type TiledMap = {
  type?: string;
  orientation?: string;
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  infinite?: boolean;
  layers: TiledLayer[];
  tilesets?: TiledTileset[];
};

export class TilemapRenderer {
  readonly container = new Container();
  readonly groundLayer = new Container();
  readonly decorationLayer = new Container();
  readonly collisionLayer = new Container();

  widthTiles = 0;
  heightTiles = 0;
  worldWidth = 0;
  worldHeight = 0;

  private readonly blockedTiles = new Set<number>();
  private tilesetFirstGid = 1;

  constructor(private readonly assets: AssetManager = assetManager) {
    this.container.label = 'TilemapRenderer';
    this.groundLayer.label = 'GroundLayer';
    this.decorationLayer.label = 'DecorationLayer';
    this.collisionLayer.label = 'CollisionLayer';
    this.collisionLayer.visible = false;

    this.container.addChild(this.groundLayer, this.decorationLayer, this.collisionLayer);
  }

  async load(mapUrl: string): Promise<void> {
    await this.assets.loadGroup(ASSET_GROUPS.tiles);

    const map = await this.loadTiledMap(mapUrl);

    this.render(map);
  }

  render(map: TiledMap): void {
    this.assertSupportedMap(map);
    this.clear();

    this.widthTiles = map.width;
    this.heightTiles = map.height;
    this.worldWidth = map.width * TILE_SIZE;
    this.worldHeight = map.height * TILE_SIZE;
    this.tilesetFirstGid = this.findTilesetFirstGid(map);

    for (const layer of map.layers) {
      if (layer.type !== 'tilelayer') {
        continue;
      }

      const normalizedName = this.normalizeLayerName(layer.name);

      if (!normalizedName) {
        continue;
      }

      if (normalizedName === 'collision') {
        this.readCollisionLayer(layer, map.width, map.height);
      }

      this.renderTileLayer(layer, normalizedName, map.width, map.height);
    }
  }

  clear(): void {
    this.groundLayer.removeChildren();
    this.decorationLayer.removeChildren();
    this.collisionLayer.removeChildren();
    this.blockedTiles.clear();
  }

  isWalkable(tileX: number, tileY: number): boolean {
    if (tileX < 0 || tileY < 0 || tileX >= this.widthTiles || tileY >= this.heightTiles) {
      return false;
    }

    return !this.blockedTiles.has(this.tileKey(tileX, tileY));
  }

  setWalkable(tileX: number, tileY: number, walkable: boolean): void {
    if (tileX < 0 || tileY < 0 || tileX >= this.widthTiles || tileY >= this.heightTiles) {
      return;
    }

    const key = this.tileKey(tileX, tileY);

    if (walkable) {
      this.blockedTiles.delete(key);
    } else {
      this.blockedTiles.add(key);
    }
  }

  private async loadTiledMap(mapUrl: string): Promise<TiledMap> {
    const response = await fetch(mapUrl);

    if (!response.ok) {
      throw new Error(`Failed to load Tiled map "${mapUrl}": ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as TiledMap;
  }

  private renderTileLayer(layer: TiledLayer, layerName: TileLayerName, mapWidth: number, mapHeight: number): void {
    const targetLayer = this.getRenderLayer(layerName);

    targetLayer.visible = layer.visible ?? true;
    targetLayer.alpha = layer.opacity ?? 1;

    for (const tile of this.iterLayerTiles(layer, mapWidth, mapHeight)) {
      if (tile.gid <= 0) {
        continue;
      }

      const textureIndex = tile.gid - this.tilesetFirstGid;

      if (textureIndex < 0) {
        continue;
      }

      const sprite = new Sprite(this.assets.getTileTexture(textureIndex));

      sprite.x = tile.x * TILE_SIZE;
      sprite.y = tile.y * TILE_SIZE;
      sprite.roundPixels = true;
      targetLayer.addChild(sprite);
    }
  }

  private readCollisionLayer(layer: TiledLayer, mapWidth: number, mapHeight: number): void {
    for (const tile of this.iterLayerTiles(layer, mapWidth, mapHeight)) {
      if (tile.gid > 0) {
        this.blockedTiles.add(this.tileKey(tile.x, tile.y));
      }
    }
  }

  private *iterLayerTiles(
    layer: TiledLayer,
    mapWidth: number,
    mapHeight: number,
  ): Generator<{ x: number; y: number; gid: number }> {
    if (layer.chunks) {
      for (const chunk of layer.chunks) {
        const data = this.parseLayerData(chunk.data, chunk.width, chunk.height, layer.name);

        for (let index = 0; index < data.length; index += 1) {
          const localX = index % chunk.width;
          const localY = Math.floor(index / chunk.width);

          yield {
            x: chunk.x + localX,
            y: chunk.y + localY,
            gid: this.normalizeGid(data[index] ?? 0),
          };
        }
      }

      return;
    }

    if (!layer.data) {
      return;
    }

    const width = layer.width ?? mapWidth;
    const height = layer.height ?? mapHeight;
    const data = this.parseLayerData(layer.data, width, height, layer.name);

    for (let index = 0; index < data.length; index += 1) {
      yield {
        x: index % width,
        y: Math.floor(index / width),
        gid: this.normalizeGid(data[index] ?? 0),
      };
    }
  }

  private parseLayerData(data: number[] | string, width: number, height: number, layerName: string): number[] {
    const parsed =
      typeof data === 'string'
        ? data
            .split(',')
            .map((value) => Number.parseInt(value.trim(), 10))
            .filter((value) => !Number.isNaN(value))
        : data;

    const expected = width * height;

    if (parsed.length !== expected) {
      throw new Error(`Layer "${layerName}" has ${parsed.length} tiles, expected ${expected}.`);
    }

    return parsed;
  }

  private normalizeGid(gid: number): number {
    return gid & TILED_FLIP_MASK;
  }

  private normalizeLayerName(name: string): TileLayerName | null {
    const normalized = name.trim().toLowerCase();

    if (normalized === 'ground' || normalized === 'decoration' || normalized === 'collision') {
      return normalized;
    }

    return null;
  }

  private getRenderLayer(layer: TileLayerName): Container {
    if (layer === 'ground') {
      return this.groundLayer;
    }

    if (layer === 'decoration') {
      return this.decorationLayer;
    }

    return this.collisionLayer;
  }

  private findTilesetFirstGid(map: TiledMap): number {
    const tilesets = map.tilesets ?? [];
    const rpgTileset = tilesets.find((tileset) => {
      const name = `${tileset.name ?? ''} ${tileset.source ?? ''}`.toLowerCase();

      return name.includes('rpg_tileset') || name.includes('rpg tileset');
    });

    return rpgTileset?.firstgid ?? tilesets[0]?.firstgid ?? 1;
  }

  private tileKey(tileX: number, tileY: number): number {
    return tileY * this.widthTiles + tileX;
  }

  private assertSupportedMap(map: TiledMap): void {
    if (map.tilewidth !== TILE_SIZE || map.tileheight !== TILE_SIZE) {
      throw new Error(`Only ${TILE_SIZE}x${TILE_SIZE} Tiled maps are supported.`);
    }

    if (map.orientation && map.orientation !== 'orthogonal') {
      throw new Error(`Only orthogonal Tiled maps are supported. Received "${map.orientation}".`);
    }
  }
}
