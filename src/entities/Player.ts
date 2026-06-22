import { AnimatedSprite, Texture } from 'pixi.js';
import { assetManager, type AssetManager } from '../assets/AssetManager';
import { ASSET_GROUPS } from '../assets/spriteNames';
import { Entity, type EntityStats } from './Entity';

const ANIMATION_FPS = 8;
const PIXI_TARGET_FPS = 60;
const ANIMATION_SPEED = ANIMATION_FPS / PIXI_TARGET_FPS;

export type FacingDirection = 'down' | 'up' | 'left' | 'right';

export type PlayerAnimation =
  | `idle_${FacingDirection}`
  | `walk_${FacingDirection}`
  | `attack_${FacingDirection}`
  | 'cast'
  | 'hurt'
  | 'death';

type PlayerAnimationTextures = Record<PlayerAnimation, Texture[]>;

export type PlayerOptions = {
  stats?: Partial<EntityStats>;
  facing?: FacingDirection;
};

const DEFAULT_PLAYER_STATS: EntityStats = {
  hp: 100,
  maxHp: 100,
  mp: 30,
  maxMp: 30,
  attack: 12,
  defense: 5,
  speed: 120,
  level: 1,
  xp: 0,
  gold: 0,
};

const PLAYER_ANIMATION_ROWS: Record<PlayerAnimation, { row: number; frames: number }> = {
  idle_down: { row: 0, frames: 4 },
  idle_left: { row: 1, frames: 4 },
  idle_right: { row: 2, frames: 4 },
  idle_up: { row: 3, frames: 4 },
  walk_down: { row: 4, frames: 4 },
  walk_left: { row: 5, frames: 4 },
  walk_right: { row: 6, frames: 4 },
  walk_up: { row: 7, frames: 4 },
  attack_down: { row: 8, frames: 2 },
  attack_left: { row: 9, frames: 2 },
  attack_right: { row: 10, frames: 2 },
  attack_up: { row: 11, frames: 2 },
  cast: { row: 12, frames: 3 },
  hurt: { row: 13, frames: 2 },
  death: { row: 14, frames: 4 },
};

export class Player extends Entity {
  readonly sprite: AnimatedSprite;

  facing: FacingDirection;

  private readonly animations: PlayerAnimationTextures;
  private currentAnimation: PlayerAnimation;

  static async create(options: PlayerOptions = {}, assets: AssetManager = assetManager): Promise<Player> {
    await assets.loadGroup(ASSET_GROUPS.characters);

    return new Player(Player.createAnimations(assets), options);
  }

  private static createAnimations(assets: AssetManager): PlayerAnimationTextures {
    return Object.fromEntries(
      Object.entries(PLAYER_ANIMATION_ROWS).map(([animation, config]) => [
        animation,
        Player.createFrameNames(config.row, config.frames).map((frameName) => assets.getCharacterTexture(frameName)),
      ]),
    ) as PlayerAnimationTextures;
  }

  private static createFrameNames(row: number, frameCount: number): string[] {
    return Array.from({ length: frameCount }, (_, col) => `char_${row}_${col}`);
  }

  private constructor(animations: PlayerAnimationTextures, options: PlayerOptions = {}) {
    super({
      ...DEFAULT_PLAYER_STATS,
      ...options.stats,
      level: Player.clampLevel(options.stats?.level ?? DEFAULT_PLAYER_STATS.level),
    });

    this.animations = animations;
    this.facing = options.facing ?? 'down';
    this.currentAnimation = `idle_${this.facing}`;
    this.sprite = new AnimatedSprite({
      textures: this.animations[this.currentAnimation],
      animationSpeed: ANIMATION_SPEED,
      autoPlay: true,
    });
    this.sprite.anchor.set(0.5, 1);
    this.sprite.roundPixels = true;
    this.maxSpeed = 3;
    this.hitbox = {
      offsetX: -8,
      offsetY: -8,
      w: 16,
      h: 16,
    };

    this.addChild(this.sprite);
  }

  setFacing(direction: FacingDirection): void {
    this.facing = direction;

    if (this.currentAnimation.startsWith('idle_')) {
      this.playIdle();
    } else if (this.currentAnimation.startsWith('walk_')) {
      this.playWalk();
    }
  }

  playIdle(direction = this.facing): void {
    this.setFacingAndAnimation(direction, `idle_${direction}`, true);
  }

  playWalk(direction = this.facing): void {
    this.setFacingAndAnimation(direction, `walk_${direction}`, true);
  }

  playAttack(direction = this.facing): void {
    this.setFacingAndAnimation(direction, `attack_${direction}`, false);
  }

  playCast(): void {
    this.playAnimation('cast', false);
  }

  playHurt(): void {
    this.playAnimation('hurt', false);
  }

  playDeath(): void {
    this.playAnimation('death', false);
  }

  addXp(amount: number): void {
    this.stats.xp = Math.max(0, this.stats.xp + amount);
  }

  addGold(amount: number): void {
    this.stats.gold = Math.max(0, this.stats.gold + amount);
  }

  setLevel(level: number): void {
    this.stats.level = Player.clampLevel(level);
  }

  private setFacingAndAnimation(direction: FacingDirection, animation: PlayerAnimation, loop: boolean): void {
    this.facing = direction;
    this.playAnimation(animation, loop);
  }

  private playAnimation(animation: PlayerAnimation, loop: boolean): void {
    if (this.currentAnimation !== animation) {
      this.currentAnimation = animation;
      this.sprite.textures = this.animations[animation];
      this.sprite.gotoAndPlay(0);
    }

    this.sprite.loop = loop;
    this.sprite.animationSpeed = ANIMATION_SPEED;
    this.sprite.play();
  }

  private static clampLevel(level: number): number {
    return Math.min(20, Math.max(1, Math.floor(level)));
  }
}
