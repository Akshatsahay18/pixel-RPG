import type { Entity } from '../entities/Entity';

const TILE_SIZE = 32;

type TileCollision = {
  isWalkable: (tileX: number, tileY: number) => boolean;
};

type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export class PhysicsSystem {
  private readonly entities = new Set<Entity>();

  constructor(private readonly tiles: TileCollision) {}

  addEntity(entity: Entity): void {
    this.entities.add(entity);
  }

  removeEntity(entity: Entity): void {
    this.entities.delete(entity);
  }

  update(deltaFrames = 1): void {
    for (const entity of this.entities) {
      this.updateEntity(entity, deltaFrames);
    }
  }

  private updateEntity(entity: Entity, deltaFrames: number): void {
    if (!entity.movementTarget) {
      entity.movementTarget = this.chooseNextTileTarget(entity);
    }

    if (!entity.movementTarget) {
      return;
    }

    this.moveTowardTarget(entity, deltaFrames);
  }

  private chooseNextTileTarget(entity: Entity): { x: number; y: number } | undefined {
    const dirX = Math.sign(entity.velocity.x);
    const dirY = Math.sign(entity.velocity.y);

    if (dirX === 0 && dirY === 0) {
      return undefined;
    }

    const currentTileX = Math.round(entity.x / TILE_SIZE);
    const currentTileY = Math.round(entity.y / TILE_SIZE);
    const candidates = this.getMovementCandidates(currentTileX, currentTileY, dirX, dirY);

    for (const candidate of candidates) {
      const targetX = candidate.x * TILE_SIZE;
      const targetY = candidate.y * TILE_SIZE;

      if (candidate.x !== currentTileX && candidate.y !== currentTileY) {
        const canMoveX = this.canOccupy(entity, candidate.x * TILE_SIZE, currentTileY * TILE_SIZE);
        const canMoveY = this.canOccupy(entity, currentTileX * TILE_SIZE, candidate.y * TILE_SIZE);

        if (!canMoveX || !canMoveY) {
          continue;
        }
      }

      if (this.canOccupy(entity, targetX, targetY)) {
        return { x: targetX, y: targetY };
      }
    }

    return undefined;
  }

  private getMovementCandidates(
    tileX: number,
    tileY: number,
    dirX: number,
    dirY: number,
  ): Array<{ x: number; y: number }> {
    if (dirX !== 0 && dirY !== 0) {
      return [
        { x: tileX + dirX, y: tileY + dirY },
        { x: tileX + dirX, y: tileY },
        { x: tileX, y: tileY + dirY },
      ];
    }

    return [{ x: tileX + dirX, y: tileY + dirY }];
  }

  private moveTowardTarget(entity: Entity, deltaFrames: number): void {
    const target = entity.movementTarget;

    if (!target) {
      return;
    }

    const dx = target.x - entity.x;
    const dy = target.y - entity.y;
    const distance = Math.hypot(dx, dy);
    const maxStep = entity.maxSpeed * deltaFrames;

    if (distance <= maxStep) {
      entity.x = target.x;
      entity.y = target.y;
      entity.movementTarget = undefined;
      return;
    }

    const stepX = (dx / distance) * maxStep;
    const stepY = (dy / distance) * maxStep;

    entity.x += stepX;
    entity.y += stepY;
  }

  private canOccupy(entity: Entity, x: number, y: number): boolean {
    const hitbox = entity.getHitboxAt(x, y);

    return this.isTileAreaWalkable(hitbox) && !this.collidesWithSolidEntity(entity, hitbox);
  }

  private isTileAreaWalkable(rect: Rect): boolean {
    const startTileX = Math.floor(rect.x / TILE_SIZE);
    const startTileY = Math.floor(rect.y / TILE_SIZE);
    const endTileX = Math.floor((rect.x + rect.w - 1) / TILE_SIZE);
    const endTileY = Math.floor((rect.y + rect.h - 1) / TILE_SIZE);

    for (let tileY = startTileY; tileY <= endTileY; tileY += 1) {
      for (let tileX = startTileX; tileX <= endTileX; tileX += 1) {
        if (!this.tiles.isWalkable(tileX, tileY)) {
          return false;
        }
      }
    }

    return true;
  }

  private collidesWithSolidEntity(entity: Entity, hitbox: Rect): boolean {
    for (const other of this.entities) {
      if (other === entity || !other.solid) {
        continue;
      }

      if (this.rectsOverlap(hitbox, other.getHitboxAt())) {
        return true;
      }
    }

    return false;
  }

  private rectsOverlap(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
}
