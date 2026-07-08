import { useEffect, useRef, useState } from "react";

export type SpringConfig = { duration: number; bounce: number };

export const SPRING_PRESETS = {
  snappy: { duration: 0.4, bounce: 0 },
  glass: { duration: 0.5, bounce: 0.15 },
  split: { duration: 0.6, bounce: 0.28 },
  bouncy: { duration: 0.7, bounce: 0.35 },
  tracking: { duration: 0.15, bounce: 0.14 },
  release: { duration: 0.35, bounce: 0.45 },
} satisfies Record<string, SpringConfig>;

export class SpringSolver {
  value: number;
  velocity = 0;
  target: number;
  readonly stiffness: number;
  readonly damping: number;

  constructor(initialValue = 0, config: SpringConfig = SPRING_PRESETS.glass) {
    this.value = initialValue;
    this.target = initialValue;
    const duration = Math.max(0.001, config.duration);
    this.stiffness = (2 * Math.PI / duration) ** 2;
    this.damping = config.bounce >= 0 ? Math.max(0.01, 1 - (4 * Math.PI * config.bounce) / duration) : (4 * Math.PI) / (duration + 4 * Math.PI * Math.abs(config.bounce));
  }

  setTarget(target: number) {
    this.target = target;
  }

  step(dt: number) {
    const displacement = this.value - this.target;
    const acceleration = -this.stiffness * displacement - this.damping * this.velocity;
    this.velocity += acceleration * dt;
    this.value += this.velocity * dt;
    return this.value;
  }

  atRest() {
    return Math.abs(this.target - this.value) < 0.001 && Math.abs(this.velocity) < 0.01;
  }
}

export function useSpring(target: number, config: SpringConfig = SPRING_PRESETS.glass) {
  const solver = useRef(new SpringSolver(target, config));
  const [value, setValue] = useState(target);

  useEffect(() => {
    solver.current.setTarget(target);
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - previous) / 1000);
      previous = now;
      const next = solver.current.step(dt);
      setValue(next);
      if (!solver.current.atRest()) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return value;
}
