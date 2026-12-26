export type SensorPoint = {
  t: string;
  i: number;
  reference: number;
};

export type RawPoint = {
  t: string;
  value: number;
};

export type MethodMetrics = {
  rmse: number | null;
  snrDb: number | null;
  changeRmse: number | null;
  changeRetentionPct: number | null;
};

export type SensorMetrics = {
  noisy: MethodMetrics;
  movingAverage: MethodMetrics;
  butterworth: MethodMetrics;
};

export type IntelSensor = {
  moteId: number;
  status: string;
  sampleCount: number;
  sourceRows: number;
  validRows: number;
  rejectedRows: number;
  rejectedPct: number | null;
  interpolatedSamples: number;
  rawUniqueSamples: number;
  start: string | null;
  end: string | null;
  sourceGapMedianSeconds: number | null;
  sourceGapMaxSeconds: number | null;
  points: SensorPoint[];
  rawPoints: RawPoint[];
  metrics: SensorMetrics;
};

export type SummaryRow = {
  method: string;
  sensorsProcessed: number;
  meanRmseC: number | null;
  medianRmseC: number | null;
  stdRmseC: number | null;
  meanSnrDb: number | null;
  medianSnrDb: number | null;
  stdSnrDb: number | null;
};

export type SweepRow = {
  configuration: string;
  method: string;
  windowSamples: number | null;
  order: number | null;
  cutoffHz: number | null;
  repetitions: number;
  meanRmseC: number | null;
  stdRmseC: number | null;
  meanSnrDb: number | null;
  stdSnrDb: number | null;
  meanChangeRmseC: number | null;
  meanChangeRetentionPct: number | null;
};

export type EdgeEffectRow = Pick<SweepRow, "method" | "windowSamples" | "order" | "cutoffHz"> & {
  sensors: number;
  minSegmentSamples: number;
  samplesPerEnd: number;
  meanRmseWholeC: number;
  meanRmseMiddleC: number;
};

export type IntelLabData = {
  metadata: {
    dataset: string;
    analysisPeriod: string;
    sensorIds: [number, number];
    sensorCount: number;
    processedSensorCount: number;
    sampleIntervalSeconds: number;
    maxSamplesPerSensor: number;
    sourceRows: number;
    rejectedTemperatureRows: number;
    rejectedTemperaturePct: number;
    temperatureBoundsC: [number, number];
    defaultNoiseStdDevC: number;
    note: string;
  };
  sensors: IntelSensor[];
  summaries: SummaryRow[];
  parameterSweep: SweepRow[];
  edgeEffect: EdgeEffectRow[];
};

export async function loadIntelLabData(): Promise<IntelLabData> {
  const response = await fetch("/data/intel-lab.json");
  if (!response.ok) throw new Error("Berkas data Intel Lab tidak dapat dimuat.");
  return (await response.json()) as IntelLabData;
}
