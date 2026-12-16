// Rain seen from above: rings spreading where drops hit the road. Runs for a few seconds, then holds still.

const RUN_MS = 4000;
const RING_MS = 1100;
const PER_SECOND = { gerimis: 4, hujan: 14, deras: 34 };

export function makeRain(canvas) {
  const pen = canvas.getContext('2d');
  let frame = 0;

  function draw(rings, now, color) {
    const { width, height } = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    }
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.strokeStyle = color;
    for (const ring of rings) {
      const age = (now - ring.born) / RING_MS;
      if (age < 0 || age > 1) continue;
      for (const lag of [0, 0.3]) {
        if (age <= lag) continue;
        const grown = (age - lag) / (1 - lag);
        pen.globalAlpha = (1 - grown) * 0.9;
        pen.lineWidth = 2.5 - grown;
        pen.beginPath();
        pen.arc(ring.x * width, ring.y * height, ring.size * (0.15 + 0.85 * grown), 0, Math.PI * 2);
        pen.stroke();
      }
    }
  }

  return function rain(kind, color, still) {
    cancelAnimationFrame(frame);
    const perSecond = PER_SECOND[kind] ?? 0;
    const started = performance.now();
    const rings = Array.from({ length: Math.round((perSecond * RUN_MS) / 1000) }, (_, i) => ({
      x: Math.random(), y: Math.random(), size: 12 + Math.random() * 34, born: started + (i / perSecond) * 1000,
    }));
    // The last frame keeps the rings that were alive just before the end, so a wet road still looks wet at rest.
    const rest = started + RUN_MS - 250;
    if (still || !rings.length) return draw(rings, rest, color);
    const step = (now) => {
      draw(rings, Math.min(now, rest), color);
      if (now < rest) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
}
