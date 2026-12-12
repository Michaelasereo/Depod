import { describe, expect, it } from "vitest";
import { arrange } from "./layout";

/* Phase 8 load test: big bentos must still arrange instantly (the canvas re-arranges on every drop). */
describe("arrange at scale", () => {
  const images = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `i${i}`, ratio: [1.33, 0.8, 1, 1.5, 0.75][i % 5] }));
  for (const n of [200, 2000]) {
    it(`places ${n} images quickly, every image once`, () => {
      const start = performance.now();
      const tiles = arrange(images(n), { starter: "hero-left", seed: 3 });
      const ms = performance.now() - start;
      expect(new Set(tiles.map((t) => t.imageId)).size).toBe(n);
      expect(ms).toBeLessThan(n === 200 ? 50 : 1000);
    });
  }
});
