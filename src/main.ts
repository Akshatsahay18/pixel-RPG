import { Application, Graphics } from 'pixi.js';
import { assetManager } from './assets/AssetManager';
import { Camera } from './Camera';
import { Entity } from './entities/Entity';
import { InputManager } from './InputManager';
import { FootstepDust } from './systems/FootstepDust';
import { PhysicsSystem } from './systems/PhysicsSystem';
import { ScreenShake } from './systems/ScreenShake';
import { DUNGEON_ENTRANCE_DOOR, TriggerSystem, type Trigger } from './systems/TriggerSystem';
import { Minimap, type MinimapEnemy, type MinimapNpc } from './ui/Minimap';
import './style.css';

const GAME_WIDTH = 800;
const GAME_HEIGHT = 600;
const WORLD_WIDTH = 1600;
const WORLD_HEIGHT = 1200;
const TILE_SIZE = 32;
const WORLD_TILES_W = WORLD_WIDTH / TILE_SIZE;
const WORLD_TILES_H = Math.floor(WORLD_HEIGHT / TILE_SIZE);
const PLAYER_START_TILE = { x: 12, y: 12 };

class Game {
  private readonly app = new Application();
  private readonly camera = new Camera(GAME_WIDTH, GAME_HEIGHT);
  private readonly screenShake = new ScreenShake(this.camera);
  private readonly footstepDust = new FootstepDust();
  private readonly physics = new PhysicsSystem({
    isWalkable: (tileX, tileY) => this.isDemoWalkable(tileX, tileY),
  });
  private readonly player = new Entity({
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
  });
  private readonly npcs: MinimapNpc[] = [
    { id: 'mayor', x: 10 * TILE_SIZE, y: 8 * TILE_SIZE },
    { id: 'merchant', x: 18 * TILE_SIZE, y: 12 * TILE_SIZE },
  ];
  private readonly enemies: MinimapEnemy[] = [
    { id: 'slime_01', x: 32 * TILE_SIZE, y: 24 * TILE_SIZE },
    { id: 'bat_01', x: 40 * TILE_SIZE, y: 30 * TILE_SIZE, seen: true },
  ];
  private readonly inventory = new Set<string>();
  private minimap?: Minimap;
  private triggerSystem?: TriggerSystem;

  async init(parent: HTMLElement): Promise<void> {
    await this.app.init({
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
      antialias: false,
      autoStart: false,
      autoDensity: true,
      backgroundColor: 0x101820,
      resolution: window.devicePixelRatio || 1,
      roundPixels: true,
    });

    this.app.canvas.className = 'game-canvas';
    parent.appendChild(this.app.canvas);

    this.camera.attachTo(this.app.stage);

    await this.preload();
    this.createScene();
    this.camera.clamp(WORLD_WIDTH, WORLD_HEIGHT);
    this.createUi();
    this.createTriggers();

    this.app.ticker.remove(this.app.render, this.app);
    this.app.ticker.add((ticker) => {
      this.update(ticker.deltaTime, ticker.deltaMS);
      this.render();
    });
    this.app.start();
  }

  update(delta: number, deltaMs: number): void {
    InputManager.update();
    const movement = InputManager.getMovementVector();
    const walking = movement.x !== 0 || movement.y !== 0;

    if (InputManager.justPressed('attack')) {
      this.screenShake.shake(4, 0.2);
    }

    this.player.setVelocity(movement.x * this.player.maxSpeed, movement.y * this.player.maxSpeed);
    this.physics.update(delta);
    this.camera.follow(this.player);
    this.footstepDust.update(delta, this.player, walking);
    this.screenShake.update(deltaMs / 1000);
    this.minimap?.update(deltaMs);
    this.triggerSystem?.update();
  }

  render(): void {
    this.app.render();
  }

  private async preload(): Promise<void> {
    await assetManager.init();
  }

  private createScene(): void {
    const ground = new Graphics()
      .rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      .fill(0x1b2838);

    const grid = new Graphics();
    for (let x = 0; x <= WORLD_WIDTH; x += 32) {
      grid.moveTo(x, 0).lineTo(x, WORLD_HEIGHT);
    }
    for (let y = 0; y <= WORLD_HEIGHT; y += 32) {
      grid.moveTo(0, y).lineTo(WORLD_WIDTH, y);
    }
    grid.stroke({ color: 0x2c3e50, width: 1, alpha: 0.8 });

    const playerSprite = new Graphics()
      .rect(-16, -16, 32, 32)
      .fill(0xffcc66)
      .rect(-8, -24, 16, 8)
      .fill(0x9ad1d4);
    this.player.x = PLAYER_START_TILE.x * TILE_SIZE;
    this.player.y = PLAYER_START_TILE.y * TILE_SIZE;
    this.player.maxSpeed = 3;
    this.player.hitbox = { offsetX: -8, offsetY: -8, w: 16, h: 16 };
    this.player.addChild(playerSprite);
    this.physics.addEntity(this.player);

    this.camera.tilemapLayer.addChild(ground, grid);
    this.camera.entityLayer.addChild(this.footstepDust.container);
    this.camera.entityLayer.addChild(this.player);
  }

  private createUi(): void {
    this.minimap = new Minimap({
      renderer: this.app.renderer,
      viewportWidth: GAME_WIDTH,
      viewportHeight: GAME_HEIGHT,
      mapWidthTiles: WORLD_TILES_W,
      mapHeightTiles: WORLD_TILES_H,
      isWalkable: (tileX, tileY) => this.isDemoWalkable(tileX, tileY),
      getPlayer: () => this.player,
      getNpcs: () => this.npcs,
      getEnemies: () => this.enemies,
    });

    this.camera.uiLayer.addChild(this.minimap.container);
  }

  private createTriggers(): void {
    this.triggerSystem = new TriggerSystem({
      uiLayer: this.camera.uiLayer,
      screenWidth: GAME_WIDTH,
      screenHeight: GAME_HEIGHT,
      getPlayerBounds: () => ({
        x: this.player.getHitboxAt().x,
        y: this.player.getHitboxAt().y,
        w: this.player.getHitboxAt().w,
        h: this.player.getHitboxAt().h,
      }),
      loadZone: async (targetMap, targetX, targetY) => {
        console.log(`Loading ${targetMap} at ${targetX},${targetY}`);
        this.player.x = targetX * TILE_SIZE;
        this.player.y = targetY * TILE_SIZE;
      },
      inventory: {
        hasItem: (itemId) => this.inventory.has(itemId),
      },
      worldLayer: this.camera.entityLayer,
      setWalkable: (tileX, tileY, walkable) => {
        console.log(`Door changed walkability at ${tileX},${tileY}: ${walkable}`);
      },
      onDoorBlocked: (trigger, requiredItem) => {
        console.log(`${trigger.name} requires ${requiredItem}.`);
      },
    });

    this.triggerSystem.setTriggers([this.createDungeonEntranceDoor()]);
  }

  private createDungeonEntranceDoor(): Trigger {
    return {
      id: DUNGEON_ENTRANCE_DOOR.id,
      name: DUNGEON_ENTRANCE_DOOR.id,
      type: 'door',
      bounds: { x: 40 * TILE_SIZE, y: 30 * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE * 2 },
      requiredItem: DUNGEON_ENTRANCE_DOOR.requiredItem,
      opened: false,
    };
  }

  private hurtPlayer(amount: number): void {
    this.player.takeDamage(amount);
    this.screenShake.shake(2, 0.1);
  }

  private isDemoWalkable(tileX: number, tileY: number): boolean {
    const outside = tileX < 0 || tileY < 0 || tileX >= WORLD_TILES_W || tileY >= WORLD_TILES_H;
    const border = tileX === 0 || tileY === 0 || tileX === WORLD_TILES_W - 1 || tileY === WORLD_TILES_H - 1;
    const ruins = tileX >= 24 && tileX <= 34 && tileY >= 16 && tileY <= 18;

    return !outside && !border && !ruins;
  }
}

const mount = document.querySelector<HTMLElement>('#app');

if (!mount) {
  throw new Error('Missing #app mount element.');
}

const game = new Game();
void game.init(mount);
