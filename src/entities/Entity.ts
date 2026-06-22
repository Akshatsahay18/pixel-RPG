import { Container, Graphics } from 'pixi.js';

export type Vector2 = {
  x: number;
  y: number;
};

export type Hitbox = {
  offsetX: number;
  offsetY: number;
  w: number;
  h: number;
};

export type EntityStats = {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  attack: number;
  defense: number;
  speed: number;
  level: number;
  xp: number;
  gold: number;
};

export class Entity extends Container {
  readonly shadow = new Graphics().ellipse(0, 4, 10, 4).fill({ color: 0x000000, alpha: 0.5 });
  stats: EntityStats;
  velocity: Vector2 = { x: 0, y: 0 };
  maxSpeed = 3;
  solid = true;
  hitbox: Hitbox = {
    offsetX: -8,
    offsetY: -8,
    w: 16,
    h: 16,
  };
  movementTarget?: Vector2;

  constructor(stats: EntityStats) {
    super();
    this.stats = stats;
    this.addChild(this.shadow);
  }

  get isAlive(): boolean {
    return this.stats.hp > 0;
  }

  takeDamage(amount: number): number {
    const damage = Math.max(0, amount - this.stats.defense);

    this.stats.hp = Math.max(0, this.stats.hp - damage);
    return damage;
  }

  heal(amount: number): void {
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
  }

  setVelocity(x: number, y: number): void {
    this.velocity.x = x;
    this.velocity.y = y;
  }

  getHitboxAt(x = this.x, y = this.y): { x: number; y: number; w: number; h: number } {
    return {
      x: x + this.hitbox.offsetX,
      y: y + this.hitbox.offsetY,
      w: this.hitbox.w,
      h: this.hitbox.h,
    };
  }
}
