"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

type Particle = { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; size: number; color: string };

export type ParticleCanvasHandle = { burst: (x: number, y: number, color: string, amount?: number) => void };

export const ParticleCanvas = forwardRef<ParticleCanvasHandle>(function ParticleCanvas(_props, forwardedRef) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pool = useRef<Particle[]>([]);
  const freeParticles = useRef<Particle[]>([]);

  useImperativeHandle(forwardedRef, () => ({
    burst(x, y, color, amount = 12) {
      const particles = pool.current;
      for (let i = 0; i < amount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 5;
        const particle = freeParticles.current.pop() ?? {
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 760,
          size: 0,
          color: "",
        };
        Object.assign(particle, {
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 380 + Math.random() * 380,
          maxLife: 760,
          size: 2 + Math.random() * 4,
          color,
        });
        particles.push(particle);
      }
      if (particles.length > 320) {
        freeParticles.current.push(...particles.splice(0, particles.length - 320));
      }
    },
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true, desynchronized: true });
    if (!canvas || !context) return;
    let frame = 0;
    let previous = performance.now();
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * ratio);
      canvas.height = Math.floor(window.innerHeight * ratio);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });
    const draw = (now: number) => {
      const dt = Math.min(32, now - previous);
      previous = now;
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      context.globalCompositeOperation = "lighter";
      for (let i = pool.current.length - 1; i >= 0; i--) {
        const particle = pool.current[i];
        particle.life -= dt;
        if (particle.life <= 0) {
          pool.current.splice(i, 1);
          freeParticles.current.push(particle);
          continue;
        }
        particle.x += particle.vx * dt * 0.06;
        particle.y += particle.vy * dt * 0.06;
        particle.vy += dt * 0.0007;
        context.globalAlpha = Math.min(1, particle.life / 180) * (particle.life / particle.maxLife);
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-[16]" />;
});
