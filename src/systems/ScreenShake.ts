import type { Camera } from '../Camera';

export class ScreenShake {
  private intensity = 0;
  private duration = 0;
  private elapsed = 0;

  constructor(private readonly camera: Camera) {}

  shake(intensity: number, duration: number): void {
    this.intensity = Math.max(this.intensity, intensity);
    this.duration = Math.max(this.duration, duration);
    this.elapsed = 0;
  }

  update(deltaSeconds: number): void {
    if (this.elapsed >= this.duration || this.duration <= 0) {
      this.camera.setShakeOffset(0, 0);
      return;
    }

    this.elapsed += deltaSeconds;

    const progress = Math.min(1, this.elapsed / this.duration);
    const decay = Math.exp(-5 * progress);
    const amount = this.intensity * decay;
    const angle = Math.random() * Math.PI * 2;

    this.camera.setShakeOffset(Math.cos(angle) * amount, Math.sin(angle) * amount);

    if (progress >= 1) {
      this.camera.setShakeOffset(0, 0);
      this.intensity = 0;
      this.duration = 0;
      this.elapsed = 0;
    }
  }
}
