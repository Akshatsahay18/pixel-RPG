import { Container, Graphics } from 'pixi.js';
import type { TiledLayer, TiledMap } from '../TilemapRenderer';

const TILE_SIZE = 32;
const FADE_SECONDS = 0.3;
const DUNGEON_ENTRANCE_DOOR_ID = 'DUNGEON_ENTRANCE';
const DUNGEON_ENTRANCE_KEY_ITEM = 'KeyItem';

export type TriggerType = 'zone_transition' | 'chest' | 'door';

export type Inventory = {
  hasItem: (itemId: string) => boolean;
};

export type TriggerBounds = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Trigger = {
  id: string;
  name: string;
  type: TriggerType;
  bounds: TriggerBounds;
  targetMap?: string;
  targetX?: number;
  targetY?: number;
  requiredItem?: string;
  opened: boolean;
};

export type TriggerSystemOptions = {
  uiLayer: Container;
  screenWidth: number;
  screenHeight: number;
  getPlayerBounds: () => TriggerBounds;
  loadZone: (targetMap: string, targetX: number, targetY: number) => Promise<void>;
  inventory?: Inventory;
  worldLayer?: Container;
  setWalkable?: (tileX: number, tileY: number, walkable: boolean) => void;
  onChest?: (trigger: Trigger) => void | Promise<void>;
  onDoorBlocked?: (trigger: Trigger, requiredItem: string) => void;
  onDoorOpened?: (trigger: Trigger) => void | Promise<void>;
};

type TiledObjectProperty = {
  name: string;
  value: string | number | boolean;
};

type TiledObject = {
  id?: number;
  name?: string;
  type?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  properties?: TiledObjectProperty[];
};

type TiledObjectLayer = TiledLayer & {
  objects?: TiledObject[];
};

export const DUNGEON_ENTRANCE_DOOR = {
  id: DUNGEON_ENTRANCE_DOOR_ID,
  requiredItem: DUNGEON_ENTRANCE_KEY_ITEM,
} as const;

export class TriggerSystem {
  private readonly triggers: Trigger[] = [];
  private readonly fadeOverlay = new Graphics();
  private activeTriggerId?: string;
  private busy = false;

  constructor(private readonly options: TriggerSystemOptions) {
    this.fadeOverlay
      .rect(0, 0, options.screenWidth, options.screenHeight)
      .fill({ color: 0x000000, alpha: 1 });
    this.fadeOverlay.alpha = 0;
    this.fadeOverlay.visible = false;

    options.uiLayer.addChild(this.fadeOverlay);
  }

  async loadFromTiledJson(mapUrl: string): Promise<void> {
    const response = await fetch(mapUrl);

    if (!response.ok) {
      throw new Error(`Failed to load trigger map "${mapUrl}": ${response.status} ${response.statusText}`);
    }

    this.loadFromTiledMap((await response.json()) as TiledMap);
  }

  loadFromTiledMap(map: TiledMap): void {
    this.triggers.length = 0;

    for (const layer of map.layers) {
      if (layer.type !== 'objectgroup') {
        continue;
      }

      const objectLayer = layer as TiledObjectLayer;

      for (const object of objectLayer.objects ?? []) {
        const trigger = this.parseTriggerObject(object);

        if (trigger) {
          this.triggers.push(trigger);
        }
      }
    }
  }

  setTriggers(triggers: Trigger[]): void {
    this.triggers.length = 0;
    this.triggers.push(...triggers);
  }

  update(): void {
    if (this.busy) {
      return;
    }

    const playerBounds = this.options.getPlayerBounds();
    const trigger = this.triggers.find((candidate) => this.overlaps(playerBounds, candidate.bounds));

    if (!trigger) {
      this.activeTriggerId = undefined;
      return;
    }

    if (trigger.id === this.activeTriggerId) {
      return;
    }

    this.activeTriggerId = trigger.id;
    void this.activate(trigger);
  }

  destroy(): void {
    this.fadeOverlay.destroy();
    this.triggers.length = 0;
  }

  private async activate(trigger: Trigger): Promise<void> {
    this.busy = true;

    try {
      if (trigger.type === 'zone_transition') {
        await this.activateZoneTransition(trigger);
      } else if (trigger.type === 'door') {
        await this.activateDoor(trigger);
      } else if (trigger.type === 'chest') {
        await this.options.onChest?.(trigger);
      }
    } finally {
      this.busy = false;
    }
  }

  private async activateZoneTransition(trigger: Trigger): Promise<void> {
    if (!trigger.targetMap || trigger.targetX === undefined || trigger.targetY === undefined) {
      throw new Error(`Zone transition "${trigger.id}" is missing targetMap, targetX, or targetY.`);
    }

    await this.fadeTo(1, FADE_SECONDS);
    await this.options.loadZone(trigger.targetMap, trigger.targetX, trigger.targetY);
    await this.fadeTo(0, FADE_SECONDS);
  }

  private async activateDoor(trigger: Trigger): Promise<void> {
    if (trigger.opened) {
      return;
    }

    const requiredItem = this.requiredItemForDoor(trigger);

    if (requiredItem && !this.options.inventory?.hasItem(requiredItem)) {
      this.options.onDoorBlocked?.(trigger, requiredItem);
      return;
    }

    await this.playDoorOpenAnimation(trigger);
    this.markDoorWalkable(trigger);
    trigger.opened = true;
    await this.options.onDoorOpened?.(trigger);
  }

  private async playDoorOpenAnimation(trigger: Trigger): Promise<void> {
    if (!this.options.worldLayer) {
      await this.wait(220);
      return;
    }

    const graphic = new Graphics()
      .rect(trigger.bounds.x, trigger.bounds.y, trigger.bounds.w, trigger.bounds.h)
      .fill({ color: 0x7a5230, alpha: 0.85 });

    this.options.worldLayer.addChild(graphic);
    await this.animate(0.22, (progress) => {
      graphic.alpha = 1 - progress;
      graphic.y = -Math.round(progress * trigger.bounds.h);
    });
    graphic.destroy();
  }

  private markDoorWalkable(trigger: Trigger): void {
    const startX = Math.floor(trigger.bounds.x / TILE_SIZE);
    const startY = Math.floor(trigger.bounds.y / TILE_SIZE);
    const endX = Math.ceil((trigger.bounds.x + trigger.bounds.w) / TILE_SIZE);
    const endY = Math.ceil((trigger.bounds.y + trigger.bounds.h) / TILE_SIZE);

    for (let tileY = startY; tileY < endY; tileY += 1) {
      for (let tileX = startX; tileX < endX; tileX += 1) {
        this.options.setWalkable?.(tileX, tileY, true);
      }
    }
  }

  private requiredItemForDoor(trigger: Trigger): string | undefined {
    if (trigger.requiredItem) {
      return trigger.requiredItem;
    }

    return trigger.id === DUNGEON_ENTRANCE_DOOR_ID || trigger.name === DUNGEON_ENTRANCE_DOOR_ID
      ? DUNGEON_ENTRANCE_KEY_ITEM
      : undefined;
  }

  private parseTriggerObject(object: TiledObject): Trigger | null {
    const properties = this.propertiesToRecord(object.properties);
    const type = this.parseTriggerType(String(properties.type ?? object.type ?? ''));

    if (!type) {
      return null;
    }

    const id = String(properties.id ?? object.name ?? object.id ?? `${type}_${this.triggers.length}`);

    return {
      id,
      name: object.name ?? id,
      type,
      bounds: {
        x: object.x,
        y: object.y,
        w: object.width ?? TILE_SIZE,
        h: object.height ?? TILE_SIZE,
      },
      targetMap: this.optionalString(properties.targetMap),
      targetX: this.optionalNumber(properties.targetX),
      targetY: this.optionalNumber(properties.targetY),
      requiredItem: this.optionalString(properties.requiredItem),
      opened: Boolean(properties.opened),
    };
  }

  private propertiesToRecord(properties: TiledObjectProperty[] = []): Record<string, string | number | boolean> {
    return Object.fromEntries(properties.map((property) => [property.name, property.value]));
  }

  private parseTriggerType(value: string): TriggerType | null {
    if (value === 'zone_transition' || value === 'chest' || value === 'door') {
      return value;
    }

    return null;
  }

  private optionalString(value: string | number | boolean | undefined): string | undefined {
    return value === undefined || value === '' ? undefined : String(value);
  }

  private optionalNumber(value: string | number | boolean | undefined): number | undefined {
    if (value === undefined || value === '') {
      return undefined;
    }

    const numberValue = Number(value);

    return Number.isFinite(numberValue) ? numberValue : undefined;
  }

  private overlaps(a: TriggerBounds, b: TriggerBounds): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private async fadeTo(targetAlpha: number, seconds: number): Promise<void> {
    this.fadeOverlay.visible = true;
    const startAlpha = this.fadeOverlay.alpha;

    await this.animate(seconds, (progress) => {
      this.fadeOverlay.alpha = startAlpha + (targetAlpha - startAlpha) * progress;
    });

    this.fadeOverlay.alpha = targetAlpha;
    this.fadeOverlay.visible = targetAlpha > 0;
  }

  private animate(seconds: number, step: (progress: number) => void): Promise<void> {
    const durationMs = seconds * 1000;

    return new Promise((resolve) => {
      const start = performance.now();

      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);

        step(progress);

        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          resolve();
        }
      };

      requestAnimationFrame(tick);
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }
}
