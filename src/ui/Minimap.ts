import { Container, Graphics, RenderTexture, Sprite, type Renderer } from 'pixi.js';

const TILE_SIZE = 32;
const UPDATE_INTERVAL_MS = 500;

type WorldPoint = {
  x: number;
  y: number;
};

export type MinimapNpc = WorldPoint & {
  id: string;
};

export type MinimapEnemy = WorldPoint & {
  id: string;
  seen?: boolean;
};

export type MinimapOptions = {
  renderer: Renderer;
  viewportWidth: number;
  viewportHeight: number;
  mapWidthTiles: number;
  mapHeightTiles: number;
  isWalkable: (tileX: number, tileY: number) => boolean;
  getPlayer: () => WorldPoint;
  getNpcs?: () => readonly MinimapNpc[];
  getEnemies?: () => readonly MinimapEnemy[];
  compactWidth?: number;
  compactHeight?: number;
  revealRadiusTiles?: number;
};

type MinimapMode = 'compact' | 'fullscreen';

export class Minimap {
  readonly container = new Container();

  private readonly mapGraphics = new Graphics();
  private readonly frameGraphics = new Graphics();
  private readonly dotsGraphics = new Graphics();
  private readonly renderTexture: RenderTexture;
  private readonly mapSprite: Sprite;
  private readonly exploredTiles = new Set<number>();

  private mode: MinimapMode = 'compact';
  private elapsedMs = UPDATE_INTERVAL_MS;
  private displayWidth: number;
  private displayHeight: number;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key.toLowerCase() === 'm') {
      this.toggleSize();
    }
  };

  constructor(private readonly options: MinimapOptions) {
    this.displayWidth = options.compactWidth ?? 150;
    this.displayHeight = options.compactHeight ?? 100;
    this.renderTexture = RenderTexture.create({
      width: options.mapWidthTiles,
      height: options.mapHeightTiles,
      resolution: 1,
      scaleMode: 'nearest',
    });
    this.mapSprite = new Sprite(this.renderTexture);

    this.container.label = 'Minimap';
    this.container.addChild(this.frameGraphics, this.mapSprite, this.dotsGraphics);
    this.applyLayout();

    window.addEventListener('keydown', this.onKeyDown);
  }

  update(deltaMs: number): void {
    this.elapsedMs += deltaMs;

    if (this.elapsedMs < UPDATE_INTERVAL_MS) {
      return;
    }

    this.elapsedMs = 0;
    this.revealAroundPlayer();
    this.drawBaseMap();
    this.drawDots();
  }

  toggleSize(): void {
    this.mode = this.mode === 'compact' ? 'fullscreen' : 'compact';
    this.applyLayout();
    this.drawDots();
  }

  markExplored(tileX: number, tileY: number): void {
    if (this.isInBounds(tileX, tileY)) {
      this.exploredTiles.add(this.tileKey(tileX, tileY));
    }
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.renderTexture.destroy(true);
    this.container.destroy({ children: true });
  }

  private drawBaseMap(): void {
    this.mapGraphics.clear();

    for (let y = 0; y < this.options.mapHeightTiles; y += 1) {
      for (let x = 0; x < this.options.mapWidthTiles; x += 1) {
        const explored = this.exploredTiles.has(this.tileKey(x, y));
        const color = explored ? (this.options.isWalkable(x, y) ? 0x303030 : 0x7a7a7a) : 0x151515;

        this.mapGraphics.rect(x, y, 1, 1).fill(color);
      }
    }

    this.options.renderer.render({
      container: this.mapGraphics,
      target: this.renderTexture,
      clear: true,
    });
  }

  private drawDots(): void {
    this.dotsGraphics.clear();
    this.drawEntities(this.options.getNpcs?.() ?? [], 0x4aa3ff, 2);
    this.drawEntities(
      (this.options.getEnemies?.() ?? []).filter((enemy) => enemy.seen || this.isExploredWorldPoint(enemy)),
      0xff4a4a,
      2,
    );
    this.drawEntities([this.options.getPlayer()], 0xffffff, 2.5);
  }

  private drawEntities(entities: readonly WorldPoint[], color: number, radius: number): void {
    for (const entity of entities) {
      const point = this.worldToMinimap(entity.x, entity.y);

      this.dotsGraphics.circle(point.x, point.y, radius).fill(color);
    }
  }

  private revealAroundPlayer(): void {
    const player = this.options.getPlayer();
    const centerX = Math.floor(player.x / TILE_SIZE);
    const centerY = Math.floor(player.y / TILE_SIZE);
    const radius = this.options.revealRadiusTiles ?? 7;

    for (let y = centerY - radius; y <= centerY + radius; y += 1) {
      for (let x = centerX - radius; x <= centerX + radius; x += 1) {
        const dx = x - centerX;
        const dy = y - centerY;

        if (dx * dx + dy * dy <= radius * radius) {
          this.markExplored(x, y);
        }
      }
    }
  }

  private applyLayout(): void {
    if (this.mode === 'compact') {
      this.displayWidth = this.options.compactWidth ?? 150;
      this.displayHeight = this.options.compactHeight ?? 100;
      this.container.x = this.options.viewportWidth - this.displayWidth - 16;
      this.container.y = 16;
    } else {
      this.displayWidth = this.options.viewportWidth;
      this.displayHeight = this.options.viewportHeight;
      this.container.x = 0;
      this.container.y = 0;
    }

    this.mapSprite.width = this.displayWidth;
    this.mapSprite.height = this.displayHeight;
    this.drawFrame();
  }

  private drawFrame(): void {
    this.frameGraphics
      .clear()
      .rect(-2, -2, this.displayWidth + 4, this.displayHeight + 4)
      .fill({ color: 0x050607, alpha: 0.86 })
      .rect(0, 0, this.displayWidth, this.displayHeight)
      .stroke({ color: 0x9aa6b2, width: 1, alpha: 0.8 });
  }

  private worldToMinimap(x: number, y: number): WorldPoint {
    return {
      x: (x / (this.options.mapWidthTiles * TILE_SIZE)) * this.displayWidth,
      y: (y / (this.options.mapHeightTiles * TILE_SIZE)) * this.displayHeight,
    };
  }

  private isExploredWorldPoint(point: WorldPoint): boolean {
    const tileX = Math.floor(point.x / TILE_SIZE);
    const tileY = Math.floor(point.y / TILE_SIZE);

    return this.exploredTiles.has(this.tileKey(tileX, tileY));
  }

  private isInBounds(tileX: number, tileY: number): boolean {
    return tileX >= 0 && tileY >= 0 && tileX < this.options.mapWidthTiles && tileY < this.options.mapHeightTiles;
  }

  private tileKey(tileX: number, tileY: number): number {
    return tileY * this.options.mapWidthTiles + tileX;
  }
}
