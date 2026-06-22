import { Container } from 'pixi.js';

type PointLike = {
  x: number;
  y: number;
};

export class Camera {
  readonly worldStage = new Container();
  readonly tilemapLayer = new Container();
  readonly entityLayer = new Container();
  readonly uiLayer = new Container();

  private readonly position: PointLike = { x: 0, y: 0 };
  private readonly shakeOffset: PointLike = { x: 0, y: 0 };
  private worldWidth = 0;
  private worldHeight = 0;

  constructor(
    private readonly viewportWidth: number,
    private readonly viewportHeight: number,
    private readonly lerp = 0.1,
  ) {
    this.worldStage.label = 'CameraWorld';
    this.tilemapLayer.label = 'TilemapLayer';
    this.entityLayer.label = 'EntityLayer';
    this.uiLayer.label = 'UiLayer';

    this.worldStage.addChild(this.tilemapLayer, this.entityLayer);
  }

  attachTo(stage: Container): void {
    stage.addChild(this.worldStage, this.uiLayer);
  }

  follow(target: PointLike): void {
    const desiredX = target.x - this.viewportWidth / 2;
    const desiredY = target.y - this.viewportHeight / 2;

    this.position.x = this.lerpValue(this.position.x, desiredX, this.lerp);
    this.position.y = this.lerpValue(this.position.y, desiredY, this.lerp);
    this.applyBounds();
    this.applyTransform();
  }

  clamp(worldW: number, worldH: number): void {
    this.worldWidth = worldW;
    this.worldHeight = worldH;
    this.applyBounds();
    this.applyTransform();
  }

  worldToScreen(x: number, y: number): PointLike {
    return {
      x: x - this.position.x,
      y: y - this.position.y,
    };
  }

  screenToWorld(x: number, y: number): PointLike {
    return {
      x: x + this.position.x,
      y: y + this.position.y,
    };
  }

  setShakeOffset(x: number, y: number): void {
    this.shakeOffset.x = x;
    this.shakeOffset.y = y;
    this.applyTransform();
  }

  private applyBounds(): void {
    const maxX = Math.max(0, this.worldWidth - this.viewportWidth);
    const maxY = Math.max(0, this.worldHeight - this.viewportHeight);

    this.position.x = Math.min(Math.max(this.position.x, 0), maxX);
    this.position.y = Math.min(Math.max(this.position.y, 0), maxY);
  }

  private applyTransform(): void {
    this.worldStage.x = -Math.round(this.position.x) + this.shakeOffset.x;
    this.worldStage.y = -Math.round(this.position.y) + this.shakeOffset.y;
  }

  private lerpValue(from: number, to: number, amount: number): number {
    return from + (to - from) * amount;
  }
}
