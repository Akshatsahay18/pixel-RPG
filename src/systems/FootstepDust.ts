import { Particle, ParticleContainer, Texture } from 'pixi.js';
import type { Entity } from '../entities/Entity';

const EMIT_EVERY_FRAMES = 8;
const PARTICLE_LIFETIME_SECONDS = 0.3;

type DustParticle = {
  particle: Particle;
  vx: number;
  vy: number;
  age: number;
};

export class FootstepDust {
  readonly container = new ParticleContainer({
    texture: Texture.WHITE,
    dynamicProperties: {
      position: true,
      color: true,
    },
    roundPixels: true,
  });

  private readonly particles: DustParticle[] = [];
  private frameCounter = 0;

  update(deltaFrames: number, entity: Entity, walking: boolean): void {
    const deltaSeconds = deltaFrames / 60;

    if (walking || entity.movementTarget) {
      this.frameCounter += deltaFrames;

      if (this.frameCounter >= EMIT_EVERY_FRAMES) {
        this.frameCounter = 0;
        this.emit(entity.x, entity.y + 7);
      }
    } else if (!walking) {
      this.frameCounter = EMIT_EVERY_FRAMES;
    }

    this.updateParticles(deltaSeconds);
  }

  private emit(x: number, y: number): void {
    for (let i = 0; i < 2; i += 1) {
      const particle = new Particle({
        texture: Texture.WHITE,
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 3,
        scaleX: 2,
        scaleY: 2,
        anchorX: 0.5,
        anchorY: 0.5,
        tint: 0x9b9b9b,
        alpha: 0.75,
      });

      this.particles.push({
        particle,
        vx: (Math.random() - 0.5) * 12,
        vy: -10 - Math.random() * 8,
        age: 0,
      });
      this.container.addParticle(particle);
    }
  }

  private updateParticles(deltaSeconds: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const dust = this.particles[i];

      dust.age += deltaSeconds;

      if (dust.age >= PARTICLE_LIFETIME_SECONDS) {
        this.container.removeParticle(dust.particle);
        this.particles.splice(i, 1);
        continue;
      }

      const progress = dust.age / PARTICLE_LIFETIME_SECONDS;

      dust.particle.x += dust.vx * deltaSeconds;
      dust.particle.y += dust.vy * deltaSeconds;
      dust.particle.alpha = 1 - progress;
      dust.particle.scaleX = 2 * (1 - progress * 0.4);
      dust.particle.scaleY = dust.particle.scaleX;
    }
  }
}
