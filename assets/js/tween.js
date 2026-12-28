// Moves a number from one value to another. Gives back a function that stops it.
const out = (t) => 1 - (1 - t) ** 4;
export function tween(from, to, ms, draw) {
  const start = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    draw(from + (to - from) * out(t));
    if (t < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}
