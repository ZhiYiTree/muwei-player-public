/**
 * Physics-based spring ease functions for GSAP.
 * Avoids GSAP's high-frequency default elastic easing oscillations
 * to produce Apple's premium "fluid gel" spring overshoot and settle.
 */

// spring(mass: 1, stiffness: 180, damping: 14)
// Highly responsive, single clean overshoot (1.16), slight undershoot (0.97), and settle.
export function springBouncy(t: number): number {
  if (t === 0) return 0;
  if (t === 1) return 1;
  // Scale time to 4.5 seconds for the physical system to settle
  const ts = t * 4.8;
  const damping = 14;
  const stiffness = 180;
  const mass = 1;
  
  const gamma = damping / (2 * mass); // 7
  const w0 = Math.sqrt(stiffness / mass); // 13.416
  const wd = Math.sqrt(w0 * w0 - gamma * gamma); // 11.445
  
  const decay = Math.exp(-gamma * ts);
  return 1 - decay * (Math.cos(wd * ts) + (gamma / wd) * Math.sin(wd * ts));
}

// spring(mass: 1, stiffness: 150, damping: 20)
// Smooth, highly damped, minor overshoot (1.04), fast settle.
export function springGentle(t: number): number {
  if (t === 0) return 0;
  if (t === 1) return 1;
  const ts = t * 4.5;
  const damping = 20;
  const stiffness = 150;
  const mass = 1;
  
  const gamma = damping / (2 * mass); // 10
  const w0 = Math.sqrt(stiffness / mass); // 12.247
  const wd = Math.sqrt(w0 * w0 - gamma * gamma); // 7.07
  
  const decay = Math.exp(-gamma * ts);
  return 1 - decay * (Math.cos(wd * ts) + (gamma / wd) * Math.sin(wd * ts));
}
