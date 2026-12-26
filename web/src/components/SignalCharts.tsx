import type { RawPoint, SensorPoint } from "@/lib/intel-data";
import type { SignalPoint } from "@/lib/simulation";
import { formatNumber } from "@/lib/format";

const plot = { width: 940, height: 300, left: 64, right: 18, top: 18, bottom: 42 };
const series = [
  { key: "reference", label: "Referensi", color: "#166e63", dash: "" },
  { key: "noisy", label: "Noisy", color: "#c77729", dash: "5 5" },
  { key: "movingAverage", label: "Moving Average", color: "#258e83", dash: "" },
  { key: "butterworth", label: "Butterworth", color: "#4d6095", dash: "" },
] as const;

export type ChartSeriesKey = typeof series[number]["key"];

function scale(value: number, min: number, max: number, size: number) {
  return min === max ? size / 2 : ((value - min) / (max - min)) * size;
}

function linePath(values: number[], x: (index: number) => number, y: (value: number) => number) {
  return values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
}

export function SignalPlot({
  points,
  selectedIndex,
  visible,
  emphasis,
}: {
  points: SignalPoint[];
  selectedIndex: number;
  visible: Record<ChartSeriesKey, boolean>;
  emphasis: ChartSeriesKey | null;
}) {
  if (!points.length) return <div className="plot-empty">Belum ada sampel yang cukup untuk menggambar sinyal.</div>;
  const innerWidth = plot.width - plot.left - plot.right;
  const innerHeight = plot.height - plot.top - plot.bottom;
  const allValues = points.flatMap((point) => [point.reference, point.noisy, point.movingAverage, point.butterworth]);
  const minValue = Math.floor(Math.min(...allValues) - 0.15);
  const maxValue = Math.ceil(Math.max(...allValues) + 0.15);
  const x = (index: number) => plot.left + scale(index, 0, Math.max(points.length - 1, 1), innerWidth);
  const y = (value: number) => plot.top + innerHeight - scale(value, minValue, maxValue, innerHeight);
  const ticks = Array.from({ length: 5 }, (_, index) => minValue + ((maxValue - minValue) * index) / 4);
  const safeIndex = Math.max(0, Math.min(selectedIndex, points.length - 1));

  return (
    <svg className="signal-svg" viewBox={`0 0 ${plot.width} ${plot.height}`} role="img" aria-label="Grafik suhu referensi, noisy, Moving Average, dan Butterworth terhadap sampel">
      <title>Perbandingan sinyal suhu pada setiap sampel</title>
      {ticks.map((tick, index) => {
        const position = y(tick);
        return (
          <g key={index}>
            <line x1={plot.left} x2={plot.width - plot.right} y1={position} y2={position} className="chart-gridline" />
            <text x={plot.left - 12} y={position + 4} textAnchor="end" className="chart-label">{formatNumber(tick, 1)}°</text>
          </g>
        );
      })}
      <line x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.height - plot.bottom} className="chart-axis" />
      <line x1={plot.left} x2={plot.width - plot.right} y1={plot.height - plot.bottom} y2={plot.height - plot.bottom} className="chart-axis" />
      <text x={plot.left} y={plot.height - 10} className="chart-label">0</text>
      <text x={plot.width - plot.right} y={plot.height - 10} textAnchor="end" className="chart-label">{points.length - 1} sampel</text>
      {series.map(({ key }) => {
        const opacity = !visible[key] ? 0 : emphasis && emphasis !== key ? 0.17 : 1;
        const path = linePath(points.map((point) => point[key]), x, y);
        const style = series.find((item) => item.key === key)!;
        return <path key={key} d={path} fill="none" stroke={style.color} strokeWidth={key === "reference" ? 2.6 : 2.1} strokeDasharray={style.dash || undefined} opacity={opacity} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />;
      })}
      <line x1={x(safeIndex)} x2={x(safeIndex)} y1={plot.top} y2={plot.height - plot.bottom} className="chart-cursor" />
      <circle cx={x(safeIndex)} cy={y(points[safeIndex].reference)} r="5" className="chart-cursor-dot" />
    </svg>
  );
}

export function FilterMethodPreview({
  points,
  method,
  moteId,
}: {
  points: SignalPoint[];
  method: "movingAverage" | "butterworth";
  moteId: number;
}) {
  if (!points.length) return <div className="plot-empty">Belum ada sampel untuk ditampilkan.</div>;

  const chartPoints = points;
  const width = 640;
  const height = 176;
  const left = 42;
  const right = 10;
  const top = 10;
  const bottom = 26;
  const values = chartPoints.flatMap((point) => [point.reference, point.noisy, point[method]]);
  const min = Math.floor(Math.min(...values) * 2) / 2 - 0.25;
  const max = Math.ceil(Math.max(...values) * 2) / 2 + 0.25;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const x = (index: number) => left + scale(index, 0, Math.max(chartPoints.length - 1, 1), innerWidth);
  const y = (value: number) => top + innerHeight - scale(value, min, max, innerHeight);
  const ticks = [min, (min + max) / 2, max];
  const filterLabel = method === "movingAverage" ? "Moving Average" : "Butterworth";
  const filterColor = method === "movingAverage" ? "#258e83" : "#4d6095";

  return (
    <figure className="filter-preview">
      <figcaption className="filter-preview-heading">
        <strong>Contoh keluaran · Mote {moteId}</strong>
        <span>Seluruh {chartPoints.length} sampel pada mote ini</span>
      </figcaption>
      <svg className="filter-preview-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Perbandingan suhu referensi, noisy, dan ${filterLabel} untuk Mote ${moteId}`}>
        <title>{filterLabel} dibandingkan dengan noisy dan referensi, Mote {moteId}</title>
        {ticks.map((tick, index) => <g key={index}>
          <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className="chart-gridline" />
          <text x={left - 6} y={y(tick) + 3} textAnchor="end" className="filter-preview-label">{formatNumber(tick, 1)}°</text>
        </g>)}
        <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} className="chart-axis" />
        <path d={linePath(chartPoints.map((point) => point.noisy), x, y)} fill="none" stroke="#c77729" strokeWidth="1.25" strokeDasharray="4 4" opacity=".78" vectorEffect="non-scaling-stroke" />
        <path d={linePath(chartPoints.map((point) => point.reference), x, y)} fill="none" stroke="#166e63" strokeWidth="1.6" opacity=".88" vectorEffect="non-scaling-stroke" />
        <path d={linePath(chartPoints.map((point) => point[method]), x, y)} fill="none" stroke={filterColor} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
        <text x={left} y={height - 7} className="filter-preview-label">sampel 1</text>
        <text x={width - right} y={height - 7} textAnchor="end" className="filter-preview-label">sampel {chartPoints.length}</text>
      </svg>
      <div className="filter-preview-legend" aria-label="Keterangan garis grafik">
        <span><i className="preview-line reference" />Referensi</span>
        <span><i className="preview-line noisy" />Noisy</span>
        <span><i className="preview-line output" style={{ backgroundColor: filterColor }} />{filterLabel}</span>
      </div>
    </figure>
  );
}

export function RawComparisonChart({ points, rawPoints }: { points: SensorPoint[]; rawPoints: RawPoint[] }) {
  const width = 940;
  const height = 250;
  const left = 64;
  const right = 18;
  const top = 16;
  const bottom = 38;
  if (!points.length || !rawPoints.length) return <div className="plot-empty">Data mentah sensor ini tidak tersedia.</div>;
  const start = new Date(points[0].t.replace(" ", "T")).getTime();
  const end = new Date(points[points.length - 1].t.replace(" ", "T")).getTime();
  const values = [...points.map((point) => point.reference), ...rawPoints.map((point) => point.value)];
  const min = Math.floor(Math.min(...values) - 0.25);
  const max = Math.ceil(Math.max(...values) + 0.25);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const timePosition = (value: string) => {
    const date = new Date(value.replace(" ", "T")).getTime();
    return left + scale(date, start, end, plotWidth);
  };
  const y = (value: number) => top + plotHeight - scale(value, min, max, plotHeight);
  const ticks = Array.from({ length: 4 }, (_, index) => min + ((max - min) * index) / 3);
  const referencePath = points.map((point, index) => `${index === 0 ? "M" : "L"}${timePosition(point.t).toFixed(1)},${y(point.reference).toFixed(1)}`).join(" ");

  return (
    <svg className="signal-svg raw-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Perbandingan pengukuran suhu mentah dengan titik grid hasil resampling">
      <title>Suhu mentah dan hasil preprocessing</title>
      {ticks.map((tick, index) => {
        const position = y(tick);
        return <g key={index}><line x1={left} x2={width - right} y1={position} y2={position} className="chart-gridline" /><text x={left - 12} y={position + 4} textAnchor="end" className="chart-label">{formatNumber(tick, 1)}°</text></g>;
      })}
      <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} className="chart-axis" />
      {rawPoints.map((point, index) => <circle key={`${point.t}-${index}`} cx={timePosition(point.t)} cy={y(point.value)} r="1.9" className="raw-dot"><title>Mentah: {formatNumber(point.value, 2)} °C</title></circle>)}
      <path d={referencePath} fill="none" className="raw-reference-line" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <text x={left} y={height - 10} className="chart-label">awal segmen</text>
      <text x={width - right} y={height - 10} textAnchor="end" className="chart-label">akhir segmen</text>
    </svg>
  );
}

export function ErrorPlot({ points }: { points: SignalPoint[] }) {
  const width = 940;
  const height = 220;
  const left = 64;
  const right = 18;
  const top = 14;
  const bottom = 34;
  const errors = [
    { key: "noisy" as const, color: "#c77729", dash: "5 5" },
    { key: "movingAverage" as const, color: "#258e83", dash: "" },
    { key: "butterworth" as const, color: "#4d6095", dash: "" },
  ];
  const amplitude = Math.max(0.05, ...points.flatMap((point) => errors.map((entry) => Math.abs(point[entry.key] - point.reference))));
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const x = (index: number) => left + scale(index, 0, Math.max(points.length - 1, 1), innerWidth);
  const y = (value: number) => top + scale(amplitude - value, 0, amplitude * 2, innerHeight);
  return (
    <svg className="signal-svg error-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Error keluaran filter terhadap sinyal referensi">
      <title>Error signal: keluaran dikurangi nilai referensi</title>
      {[amplitude, 0, -amplitude].map((tick, index) => <g key={index}><line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? "error-zero-line" : "chart-gridline"} /><text x={left - 12} y={y(tick) + 4} textAnchor="end" className="chart-label">{formatNumber(tick, 2)}°</text></g>)}
      {errors.map((entry) => <path key={entry.key} d={linePath(points.map((point) => point[entry.key] - point.reference), x, y)} fill="none" stroke={entry.color} strokeWidth="1.8" strokeDasharray={entry.dash || undefined} vectorEffect="non-scaling-stroke" />)}
      <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} className="chart-axis" />
      <text x={left} y={height - 8} className="chart-label">sampel 1</text><text x={width - right} y={height - 8} textAnchor="end" className="chart-label">sampel {points.length}</text>
    </svg>
  );
}

export { series as signalSeries };
