import type { SensorPoint } from "@/lib/intel-data";

export type SimulationParameters = {
  samplingIntervalSeconds: number;
  sampleCount: number;
  noiseStdDevC: number;
  seed: number;
  movingAverageWindow: number;
  butterworthOrder: 2 | 4;
  butterworthCutoffHz: number;
};

export type SignalPoint = {
  index: number;
  elapsedSeconds: number;
  reference: number;
  noisy: number;
  movingAverage: number;
  butterworth: number;
};

export type CalculatedMetrics = {
  rmse: number;
  snrDb: number;
  changeRmse: number;
  changeRetentionPct: number;
  changeCorrelation: number;
};

export type SimulationResult = {
  points: SignalPoint[];
  metrics: {
    noisy: CalculatedMetrics;
    movingAverage: CalculatedMetrics;
    butterworth: CalculatedMetrics;
  };
  availableSamples: number;
};

export const DEFAULT_PARAMETERS: SimulationParameters = {
  samplingIntervalSeconds: 31,
  sampleCount: 754,
  noiseStdDevC: 0.5,
  seed: 42,
  movingAverageWindow: 5,
  butterworthOrder: 2,
  butterworthCutoffHz: 0.003,
};

type Section = [number, number, number, number, number];

export function availableSamples(points: SensorPoint[], intervalSeconds: number, baseIntervalSeconds = 31) {
  if (points.length < 2 || intervalSeconds <= 0) return points.length;
  const duration = (points.length - 1) * baseIntervalSeconds;
  return Math.min(points.length, Math.floor(duration / intervalSeconds) + 1);
}

function resample(points: SensorPoint[], intervalSeconds: number, count: number, baseIntervalSeconds: number) {
  return Array.from({ length: count }, (_, index) => {
    const sourcePosition = (index * intervalSeconds) / baseIntervalSeconds;
    const left = Math.min(Math.floor(sourcePosition), points.length - 1);
    const right = Math.min(left + 1, points.length - 1);
    const fraction = sourcePosition - left;
    return points[left].reference + (points[right].reference - points[left].reference) * fraction;
  });
}

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianNoise(count: number, seed: number, standardDeviation: number) {
  const random = seededRandom(seed);
  const output: number[] = [];
  while (output.length < count) {
    const first = Math.max(random(), Number.EPSILON);
    const second = random();
    const magnitude = Math.sqrt(-2 * Math.log(first));
    output.push(magnitude * Math.cos(2 * Math.PI * second) * standardDeviation);
    if (output.length < count) output.push(magnitude * Math.sin(2 * Math.PI * second) * standardDeviation);
  }
  return output;
}

function movingAverage(values: number[], window: number) {
  const left = Math.floor(window / 2);
  const right = window - 1 - left;
  const padded = [
    ...Array.from({ length: left }, () => values[0]),
    ...values,
    ...Array.from({ length: right }, () => values[values.length - 1]),
  ];
  return values.map((_, index) => {
    let total = 0;
    for (let offset = 0; offset < window; offset += 1) total += padded[index + offset];
    return total / window;
  });
}

function butterworthSections(order: 2 | 4, cutoffHz: number, sampleRateHz: number): Section[] {
  const k = Math.tan((Math.PI * cutoffHz) / sampleRateHz);
  const sections: Section[] = [];
  for (let pairIndex = 0; pairIndex < order / 2; pairIndex += 1) {
    const q = 1 / (2 * Math.sin(((2 * pairIndex + 1) * Math.PI) / (2 * order)));
    const denominator = 1 + k / q + k * k;
    sections.push([
      (k * k) / denominator,
      (2 * k * k) / denominator,
      (k * k) / denominator,
      (2 * (k * k - 1)) / denominator,
      (1 - k / q + k * k) / denominator,
    ]);
  }
  return sections;
}

function applySections(values: number[], sections: Section[]) {
  let result = values;
  for (const [b0, b1, b2, a1, a2] of sections) {
    const first = result[0];
    const dcGain = (b0 + b1 + b2) / (1 + a1 + a2);
    const outputFirst = dcGain * first;
    let z1 = outputFirst - b0 * first;
    let z2 = b2 * first - a2 * outputFirst;
    const filtered = new Array<number>(result.length);
    for (let index = 0; index < result.length; index += 1) {
      const sample = result[index];
      const output = b0 * sample + z1;
      [z1, z2] = [b1 * sample - a1 * output + z2, b2 * sample - a2 * output];
      filtered[index] = output;
    }
    result = filtered;
  }
  return result;
}

function butterworthZeroPhase(values: number[], order: 2 | 4, cutoffHz: number, sampleRateHz: number) {
  const sections = butterworthSections(order, cutoffHz, sampleRateHz);
  const padLength = 3 * (2 * sections.length + 1);
  if (values.length <= padLength + 1) {
    throw new Error(`Butterworth orde ${order} memerlukan lebih dari ${padLength + 1} sampel.`);
  }
  const left = Array.from({ length: padLength }, (_, index) => 2 * values[0] - values[padLength - index]);
  const right = Array.from({ length: padLength }, (_, index) => 2 * values[values.length - 1] - values[values.length - 2 - index]);
  const forward = applySections([...left, ...values, ...right], sections);
  const backward = applySections([...forward].reverse(), sections).reverse();
  return backward.slice(padLength, padLength + values.length);
}

function calculateMetrics(reference: number[], estimate: number[]): CalculatedMetrics {
  const errors = estimate.map((value, index) => value - reference[index]);
  const errorPower = errors.reduce((sum, value) => sum + value * value, 0) / errors.length;
  const mean = reference.reduce((sum, value) => sum + value, 0) / reference.length;
  const signalPower = reference.reduce((sum, value) => sum + (value - mean) ** 2, 0) / reference.length;
  const rmse = Math.sqrt(errorPower);
  const snrDb = errorPower > 0 && signalPower > 0 ? 10 * Math.log10(signalPower / errorPower) : Number.NaN;
  const referenceChanges = reference.slice(1).map((value, index) => value - reference[index]);
  const estimateChanges = estimate.slice(1).map((value, index) => value - estimate[index]);
  const changeRmse = Math.sqrt(
    estimateChanges.reduce((sum, value, index) => sum + (value - referenceChanges[index]) ** 2, 0) / estimateChanges.length,
  );
  const referenceChangeMean = referenceChanges.reduce((sum, value) => sum + value, 0) / referenceChanges.length;
  const estimateChangeMean = estimateChanges.reduce((sum, value) => sum + value, 0) / estimateChanges.length;
  const centeredReference = referenceChanges.map((value) => value - referenceChangeMean);
  const centeredEstimate = estimateChanges.map((value) => value - estimateChangeMean);
  const referenceVariance = centeredReference.reduce((sum, value) => sum + value * value, 0) / centeredReference.length;
  const estimateVariance = centeredEstimate.reduce((sum, value) => sum + value * value, 0) / centeredEstimate.length;
  const covariance = centeredReference.reduce((sum, value, index) => sum + value * centeredEstimate[index], 0) / centeredReference.length;
  return {
    rmse,
    snrDb,
    changeRmse,
    changeRetentionPct: referenceVariance > 0 ? (100 * covariance) / referenceVariance : Number.NaN,
    changeCorrelation: referenceVariance > 0 && estimateVariance > 0 ? covariance / Math.sqrt(referenceVariance * estimateVariance) : Number.NaN,
  };
}

export function runSimulation(
  source: SensorPoint[],
  parameters: SimulationParameters,
  baseIntervalSeconds = 31,
): SimulationResult {
  if (source.length < 18) throw new Error("Sensor ini membutuhkan setidaknya 18 sampel untuk evaluasi filter.");
  const sampleRate = 1 / parameters.samplingIntervalSeconds;
  const nyquist = sampleRate / 2;
  if (parameters.butterworthCutoffHz <= 0 || parameters.butterworthCutoffHz >= nyquist) {
    throw new Error(`Cutoff harus lebih kecil dari frekuensi Nyquist ${nyquist.toFixed(5)} Hz.`);
  }
  const maxSamples = availableSamples(source, parameters.samplingIntervalSeconds, baseIntervalSeconds);
  const count = Math.max(18, Math.min(parameters.sampleCount, maxSamples));
  const reference = resample(source, parameters.samplingIntervalSeconds, count, baseIntervalSeconds);
  const noise = gaussianNoise(count, parameters.seed, parameters.noiseStdDevC);
  const noisy = reference.map((value, index) => value + noise[index]);
  const moving = movingAverage(noisy, parameters.movingAverageWindow);
  const butterworth = butterworthZeroPhase(noisy, parameters.butterworthOrder, parameters.butterworthCutoffHz, sampleRate);
  const points = reference.map((value, index) => ({
    index,
    elapsedSeconds: index * parameters.samplingIntervalSeconds,
    reference: value,
    noisy: noisy[index],
    movingAverage: moving[index],
    butterworth: butterworth[index],
  }));
  return {
    points,
    metrics: {
      noisy: calculateMetrics(reference, noisy),
      movingAverage: calculateMetrics(reference, moving),
      butterworth: calculateMetrics(reference, butterworth),
    },
    availableSamples: maxSamples,
  };
}
