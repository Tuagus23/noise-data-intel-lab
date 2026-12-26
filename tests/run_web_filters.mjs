// Menjalankan filter web pada sinyal tetap. Kasus dibaca dari stdin dan hasil ditulis ke stdout (JSON).
// Node >= 22.18 membaca TypeScript secara langsung, jadi `npm install` tidak diperlukan.
import { readFileSync } from "node:fs";
import { runSimulation } from "../web/src/lib/simulation.ts";

const cases = JSON.parse(readFileSync(0, "utf8"));
const results = cases.map(({ signal, window, order, cutoffHz, intervalSeconds }) => {
  const { points } = runSimulation(
    signal.map((reference) => ({ reference })),
    {
      samplingIntervalSeconds: intervalSeconds,
      sampleCount: signal.length,
      noiseStdDevC: 0, // Tanpa noise: masukan filter sama persis dengan sinyal tetap.
      seed: 0,
      movingAverageWindow: window,
      butterworthOrder: order,
      butterworthCutoffHz: cutoffHz,
    },
    intervalSeconds, // Interval dasar sama dengan interval sampling: tidak ada resampling.
  );
  return {
    input: points.map((point) => point.noisy),
    movingAverage: points.map((point) => point.movingAverage),
    butterworth: points.map((point) => point.butterworth),
  };
});
process.stdout.write(JSON.stringify(results));
