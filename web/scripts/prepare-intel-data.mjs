import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import path from "node:path";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = path.resolve(webRoot, "..");
const outputs = path.join(projectRoot, "results_54");
const publicData = path.join(webRoot, "public", "data");

function parseCsv(text) {
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = headerLine.split(",");
  return lines.map((line) => {
    const values = line.split(",");
    return Object.fromEntries(headers.map((key, index) => [key, values[index] ?? ""]));
  });
}

function numberOrNull(value) {
  if (value === "" || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const qualityRows = parseCsv(await readFile(path.join(outputs, "data_quality_by_sensor.csv"), "utf8"));
const metricRows = parseCsv(await readFile(path.join(outputs, "per_sensor_metrics.csv"), "utf8"));
const summaryRows = parseCsv(await readFile(path.join(outputs, "metrics.csv"), "utf8"));
const sweepRows = parseCsv(await readFile(path.join(outputs, "parameter_sweep_summary.csv"), "utf8"));
const edgeRows = parseCsv(await readFile(path.join(outputs, "parameter_sweep_edge_effect.csv"), "utf8"));
const seriesRows = parseCsv(await readFile(path.join(outputs, "filtered_all_sensors.csv"), "utf8"));

const metricsById = new Map(metricRows.map((row) => [Number(row.mote_id), row]));
const seriesById = new Map();

for (const row of seriesRows) {
  const id = Number(row.mote_id);
  const points = seriesById.get(id) ?? [];
  points.push({
    t: row.timestamp,
    i: Number(row.sample_index),
    reference: Number(row.reference_temp_c),
  });
  seriesById.set(id, points);
}

const sensors = qualityRows.map((quality) => {
  const id = Number(quality.mote_id);
  const metrics = metricsById.get(id) ?? {};
  return {
    moteId: id,
    status: quality.status,
    sampleCount: Number(quality.segment_samples || 0),
    sourceRows: Number(quality.raw_sensor_rows || 0),
    validRows: Number(quality.valid_temperature_rows || 0),
    rejectedRows: Number(quality.out_of_range_temperature_rows || 0),
    rejectedPct: numberOrNull(quality.out_of_range_pct_of_raw_rows),
    interpolatedSamples: Number(quality.interpolated_grid_points || 0),
    rawUniqueSamples: Number(quality.valid_unique_raw_observations_in_segment || 0),
    start: quality.segment_start || null,
    end: quality.segment_end || null,
    sourceGapMedianSeconds: numberOrNull(quality.source_gap_median_seconds),
    sourceGapMaxSeconds: numberOrNull(quality.source_gap_max_seconds),
    points: seriesById.get(id) ?? [],
    metrics: {
      noisy: {
        rmse: numberOrNull(metrics["rmse_Sinyal noisy"]),
        snrDb: numberOrNull(metrics["snr_db_Sinyal noisy"]),
        changeRmse: numberOrNull(metrics["change_rmse_Sinyal noisy"]),
        changeRetentionPct: numberOrNull(metrics["change_retention_pct_Sinyal noisy"]),
      },
      movingAverage: {
        rmse: numberOrNull(metrics["rmse_Moving Average"]),
        snrDb: numberOrNull(metrics["snr_db_Moving Average"]),
        changeRmse: numberOrNull(metrics["change_rmse_Moving Average"]),
        changeRetentionPct: numberOrNull(metrics["change_retention_pct_Moving Average"]),
      },
      butterworth: {
        rmse: numberOrNull(metrics["rmse_Butterworth Low-Pass"]),
        snrDb: numberOrNull(metrics["snr_db_Butterworth Low-Pass"]),
        changeRmse: numberOrNull(metrics["change_rmse_Butterworth Low-Pass"]),
        changeRetentionPct: numberOrNull(metrics["change_retention_pct_Butterworth Low-Pass"]),
      },
    },
  };
});

const totalRawRows = qualityRows.reduce((sum, row) => sum + Number(row.raw_sensor_rows || 0), 0);
const totalRejectedRows = qualityRows.reduce((sum, row) => sum + Number(row.out_of_range_temperature_rows || 0), 0);
const processedSensors = sensors.filter((sensor) => sensor.status === "processed");

const segmentsById = new Map(metricRows.map((row) => [Number(row.mote_id), row]));
const rawPointsById = new Map();
const source = createInterface({ input: createReadStream(path.join(projectRoot, "data", "data.txt.gz")).pipe(createGunzip()), crlfDelay: Infinity });
for await (const line of source) {
  const match = line.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}(?:\.\d+)?)\s+(.*)$/);
  if (!match) continue;
  const [, date, time, tail] = match;
  const columns = tail.trimEnd().split(" ");
  if (columns.length > 6) continue;
  while (columns.length < 6) columns.push("");
  const moteId = Number(columns[1]);
  const segment = segmentsById.get(moteId);
  if (!segment?.segment_start || !segment.segment_end) continue;
  const timestamp = `${date} ${time}`;
  if (timestamp < segment.segment_start || timestamp > segment.segment_end) continue;
  const rawTemperature = columns[2].trim();
  if (!rawTemperature) continue;
  const temperature = Number(rawTemperature);
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 50) continue;
  const points = rawPointsById.get(moteId) ?? [];
  points.push({ t: timestamp, value: temperature });
  rawPointsById.set(moteId, points);
}
for (const sensor of sensors) sensor.rawPoints = rawPointsById.get(sensor.moteId) ?? [];

const payload = {
  metadata: {
    dataset: "Intel Berkeley Research Lab Sensor Data",
    timeZone: "dataset-local timestamps",
    analysisPeriod: "2004-02-28 hingga 2004-04-05",
    sensorIds: [1, 54],
    sensorCount: sensors.length,
    processedSensorCount: processedSensors.length,
    sampleIntervalSeconds: 31,
    maxSamplesPerSensor: Math.max(...sensors.map((sensor) => sensor.sampleCount)),
    sourceRows: totalRawRows,
    rejectedTemperatureRows: totalRejectedRows,
    rejectedTemperaturePct: totalRawRows ? (totalRejectedRows / totalRawRows) * 100 : 0,
    temperatureBoundsC: [0, 50],
    defaultNoiseStdDevC: 0.5,
    note: "Sinyal referensi sudah melalui pembersihan, pemilihan segmen kontigu, resampling 31 detik, dan interpolasi linear.",
  },
  sensors,
  summaries: summaryRows.map((row) => ({
    method: row.condition,
    sensorsProcessed: Number(row.sensors_processed),
    meanRmseC: numberOrNull(row.mean_rmse_c),
    medianRmseC: numberOrNull(row.median_rmse_c),
    stdRmseC: numberOrNull(row.std_rmse_c),
    meanSnrDb: numberOrNull(row.mean_snr_db),
    medianSnrDb: numberOrNull(row.median_snr_db),
    stdSnrDb: numberOrNull(row.std_snr_db),
  })),
  parameterSweep: sweepRows.map((row) => ({
    configuration: row.configuration,
    method: row.method,
    windowSamples: numberOrNull(row.window_samples),
    order: numberOrNull(row.order),
    cutoffHz: numberOrNull(row.cutoff_hz),
    repetitions: Number(row.repetitions),
    meanRmseC: numberOrNull(row.mean_rmse_c),
    stdRmseC: numberOrNull(row.std_between_trials_rmse_c),
    meanSnrDb: numberOrNull(row.mean_snr_db),
    stdSnrDb: numberOrNull(row.std_between_trials_snr_db),
    meanChangeRmseC: numberOrNull(row.mean_change_rmse_c_per_sample),
    meanChangeRetentionPct: numberOrNull(row.mean_change_retention_pct),
  })),
  edgeEffect: edgeRows.map((row) => ({
    method: row.method,
    windowSamples: numberOrNull(row.window_samples),
    order: numberOrNull(row.order),
    cutoffHz: numberOrNull(row.cutoff_hz),
    sensors: Number(row.sensors_per_trial),
    minSegmentSamples: Number(row.min_segment_samples),
    samplesPerEnd: Number(row.samples_per_end),
    meanRmseWholeC: Number(row.mean_rmse_whole_c),
    meanRmseMiddleC: Number(row.mean_rmse_middle_c),
  })),
};

await mkdir(publicData, { recursive: true });
await writeFile(path.join(publicData, "intel-lab.json"), JSON.stringify(payload));
const totalRawObservations = sensors.reduce((sum, sensor) => sum + sensor.rawPoints.length, 0);
console.log(`Prepared ${sensors.length} sensors, ${processedSensors.length} usable series, and ${totalRawObservations} raw observations.`);
