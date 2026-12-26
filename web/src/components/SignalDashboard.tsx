"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Activity, ArrowDownRight, ArrowUpRight, Database, LogOut, Save, SlidersHorizontal, Thermometer } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { AdminOverview } from "@/components/AdminOverview";
import { SignalFlowDiagram } from "@/components/SignalFlowDiagram";
import { useSmoothScroll } from "@/components/SmoothScrollProvider";
import { ErrorPlot, FilterMethodPreview, RawComparisonChart, SignalPlot, signalSeries, type ChartSeriesKey } from "@/components/SignalCharts";
import { formatDate, formatElapsed, formatNumber, integerFormat } from "@/lib/format";
import { loadIntelLabData, type EdgeEffectRow, type IntelLabData, type IntelSensor, type SweepRow } from "@/lib/intel-data";
import { availableSamples, DEFAULT_PARAMETERS, runSimulation, type SimulationParameters, type SimulationResult } from "@/lib/simulation";

type SavedRun = {
  id: string;
  name: string;
  parameters: Record<string, unknown>;
  metrics: Record<string, { rmse?: number; snrDb?: number; changeRetentionPct?: number }>;
  created_at: string;
};

type SavedRunsStatus = "loading" | "ready" | "error";

const methodRows = [
  { key: "noisy", label: "Sinyal noisy", className: "method-noisy" },
  { key: "movingAverage", label: "Moving Average", className: "method-average" },
  { key: "butterworth", label: "Butterworth", className: "method-butterworth" },
] as const;

const dashboardSections = [
  { id: "data", label: "Dataset" },
  { id: "proses", label: "Proses" },
  { id: "evaluasi", label: "Evaluasi" },
  { id: "simulasi", label: "Simulasi" },
] as const;
const adminDashboardSections = [...dashboardSections, { id: "admin", label: "Admin" }] as const;
type DashboardSectionId = (typeof adminDashboardSections)[number]["id"];

function HeaderActions() {
  const { client, loading, user } = useAuth();
  if (loading) return <span className="account-loading" aria-label="Memeriksa akun" />;
  if (!user) return <Link href="/auth?next=%2F%23simulasi" className="button button-quiet">Masuk untuk menyimpan</Link>;
  return <button className="button button-quiet" onClick={() => client?.auth.signOut({ scope: "local" })}><LogOut size={15} /> Keluar</button>;
}

function LoadingDashboard() {
  return <main className="loading-page"><div className="loading-mark"><Activity size={21} /></div><p>Menyiapkan data suhu Intel Lab…</p></main>;
}

function InfoSection({ id, title, copy, children, className = "" }: { id: string; title: string; copy?: string; children: ReactNode; className?: string }) {
  return <section id={id} className={`content-section ${className}`}><div className="section-heading"><h2>{title}</h2>{copy && <p>{copy}</p>}</div>{children}</section>;
}

function EvaluationTable({ summaries }: { summaries: IntelLabData["summaries"] }) {
  return (
    <div className="table-wrap">
      <p className="table-scroll-hint">Geser tabel untuk melihat semua kolom.</p>
      <table className="data-table evaluation-table">
        <thead><tr><th>Metode</th><th>RMSE rata-rata <span>(°C)</span></th><th>SNR rata-rata <span>(dB)</span></th><th>Arti sederhananya</th></tr></thead>
        <tbody>{summaries.map((row) => <tr key={row.method}>
          <td>{row.method}</td><td>{formatNumber(row.meanRmseC, 3)}</td><td>{formatNumber(row.meanSnrDb, 2)}</td>
          <td>{row.method === "Sinyal noisy" ? "Gangguan masih terlihat" : row.method === "Moving Average" ? "Error turun; sebagian perubahan ikut halus" : "Error paling rendah pada konfigurasi default"}</td>
        </tr>)}</tbody>
      </table>
      <p className="table-note">Rata-rata lintas {summaries[0]?.sensorsProcessed ?? 53} sensor yang berhasil diproses. Angka ini berasal dari konfigurasi default proyek dan bukan pengukuran suhu fisik.</p>
    </div>
  );
}

function SensorQualityTable({ sensors }: { sensors: IntelSensor[] }) {
  const [query, setQuery] = useState("");
  const rows = sensors.filter((sensor) => `mote ${sensor.moteId}`.includes(query.trim().toLowerCase()) || `${sensor.moteId}`.includes(query.trim()));
  return (
    <div className="quality-table-shell">
      <div className="table-toolbar"><div><strong>Kualitas per sensor</strong><span>Semua ID mote dalam cakupan 1–54</span></div><label className="search-control"><span className="sr-only">Cari sensor</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari mote…" /></label></div>
      <p className="table-scroll-hint quality-scroll-hint">Geser tabel ke samping untuk detail lainnya.</p>
      <div className="table-wrap quality-table-wrap">
        <table className="data-table quality-table">
          <thead><tr><th>Mote</th><th>Status</th><th>Baris sumber</th><th>Ditolak <span>(0–50 °C)</span></th><th>Grid sampel</th><th>Observasi mentah di segmen</th></tr></thead>
          <tbody>{rows.map((sensor) => <tr key={sensor.moteId} className={sensor.sampleCount === 0 ? "unavailable-row" : undefined}>
            <td>Mote {sensor.moteId}</td>
            <td>{sensor.sampleCount > 0 ? <span className="status-good">Siap dianalisis</span> : <span className="status-muted">Tidak ada suhu valid</span>}</td>
            <td>{integerFormat.format(sensor.sourceRows)}</td>
            <td>{sensor.rejectedPct === null ? "—" : `${formatNumber(sensor.rejectedPct, 1)}%`}</td>
            <td>{sensor.sampleCount ? `${integerFormat.format(sensor.sampleCount)} sampel` : "—"}</td>
            <td>{sensor.rawUniqueSamples ? integerFormat.format(sensor.rawUniqueSamples) : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="empty-note">Sensor dengan nomor itu tidak ditemukan.</p>}
    </div>
  );
}

function configurationLabel(row: Pick<SweepRow, "method" | "windowSamples" | "order" | "cutoffHz">) {
  return row.method === "Moving Average" ? `Moving Average · ${row.windowSamples} sampel` : `Butterworth · orde ${row.order} · ${formatNumber(row.cutoffHz, 4)} Hz`;
}

/** Konfigurasi terbaik dari tiap metode, diurutkan dari RMSE terendah. */
function bestPerMethod(rows: EdgeEffectRow[], key: "meanRmseWholeC" | "meanRmseMiddleC") {
  return ["Moving Average", "Butterworth"]
    .flatMap((method) => rows.filter((row) => row.method === method).sort((left, right) => left[key] - right[key]).slice(0, 1))
    .sort((left, right) => left[key] - right[key]);
}

function EdgeEffectNote({ rows }: { rows: EdgeEffectRow[] }) {
  const [whole] = bestPerMethod(rows, "meanRmseWholeC");
  const [middle, runnerUp] = bestPerMethod(rows, "meanRmseMiddleC");
  if (!runnerUp) return null;
  return (
    <p className="reading-rule">
      <strong>Catatan ujung sinyal:</strong> RMSE di tabel ini mencakup awal dan akhir sinyal, saat filter tidak punya data di salah satu sisi.{" "}
      {whole.method === middle.method ? "Urutan metode terbaik tidak berubah tanpa bagian itu." : `Keunggulan ${whole.method} berasal dari bagian itu.`}{" "}
      Jika {middle.samplesPerEnd} sampel di tiap ujung tidak dihitung, {configurationLabel(middle)} paling dekat ke referensi: RMSE {formatNumber(middle.meanRmseMiddleC, 3)} °C, dibanding {formatNumber(runnerUp.meanRmseMiddleC, 3)} °C untuk {configurationLabel(runnerUp)}. Uji ini memakai {middle.sensors} sensor dengan minimal {middle.minSegmentSamples} sampel.
    </p>
  );
}

function SweepTable({ rows, edgeRows }: { rows: SweepRow[]; edgeRows: EdgeEffectRow[] }) {
  const results = rows.filter((row) => row.method !== "Noisy baseline");
  return (
    <details className="sweep-details">
      <summary>Lihat uji parameter dan 30 ulangan noise</summary>
      <p>Setiap konfigurasi diuji memakai 30 seed berbeda. RMSE dan SNR dirata-ratakan pada 53 sensor per ulangan; simpangan baku menunjukkan variasi antarulangan. Pilihan di bawah ini bukan pemenang tunggal: baca akurasi bersama retensi perubahan.</p>
      <EdgeEffectNote rows={edgeRows} />
      <div className="table-wrap">
        <p className="table-scroll-hint">Geser tabel untuk melihat semua kolom.</p>
        <table className="data-table sweep-table">
          <thead><tr><th>Konfigurasi</th><th>RMSE rata-rata <span>(°C)</span></th><th>SD RMSE</th><th>SNR rata-rata <span>(dB)</span></th><th>Retensi perubahan</th></tr></thead>
          <tbody>{results.map((row) => <tr key={row.configuration}>
            <td>{configurationLabel(row)}</td>
            <td>{formatNumber(row.meanRmseC, 3)}</td><td>{formatNumber(row.stdRmseC, 4)}</td><td>{formatNumber(row.meanSnrDb, 2)}</td><td>{formatNumber(row.meanChangeRetentionPct, 1)}%</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

function ResultsStrip({ result, moteId }: { result: SimulationResult; moteId: number }) {
  return (
    <div className="results-strip" aria-live="polite">
      <div className="results-strip-heading"><div><h3>Hasil simulasi Mote {moteId}</h3><p>Metode dinilai terhadap referensi preprocessing pada {result.points.length} sampel yang sedang dipilih.</p></div><span>Parameter simulasi aktif</span></div>
      <div className="table-wrap results-table-wrap">
        <p className="table-scroll-hint">Geser tabel untuk membandingkan semua metrik.</p>
        <table className="data-table results-table">
          <thead><tr><th>Metode</th><th>RMSE <span>lebih kecil</span></th><th>SNR <span>lebih besar</span></th><th>Perubahan dipertahankan</th></tr></thead>
          <tbody>{methodRows.map((method) => {
            const metrics = result.metrics[method.key];
            return <tr key={method.key}>
              <td><span className={`method-dot ${method.className}`} />{method.label}</td>
              <td>{formatNumber(metrics.rmse, 3)} °C</td><td>{formatNumber(metrics.snrDb, 2)} dB</td><td>{formatNumber(metrics.changeRetentionPct, 1)}%</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="metric-reading"><ArrowDownRight size={15} /> RMSE mengukur jarak rata-rata dari referensi. <ArrowUpRight size={15} /> SNR membandingkan variasi referensi dengan error. Retensi 100% berarti amplitudo perubahan rata-rata sebanding; baca bersama RMSE karena retensi saja tidak cukup.</p>
      <details className="error-details"><summary>Lihat error signal terhadap referensi</summary><p>Garis menunjukkan keluaran filter dikurangi nilai referensi. Garis dekat nol berarti error pada sampel itu kecil.</p><div className="plot-legend error-legend">{methodRows.map((method) => <span key={method.key}><i className={`legend-line ${method.key}`} />{method.label}</span>)}</div><ErrorPlot points={result.points} /></details>
    </div>
  );
}

function closestRawReading(sensor: IntelSensor, elapsedSeconds: number) {
  const firstGridTimestamp = sensor.points[0]?.t;
  if (!firstGridTimestamp || sensor.rawPoints.length === 0) return null;

  const targetTime = Date.parse(`${firstGridTimestamp.replace(" ", "T")}Z`) + elapsedSeconds * 1000;
  let closest: IntelSensor["rawPoints"][number] | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const reading of sensor.rawPoints) {
    const readingTime = Date.parse(`${reading.t.replace(" ", "T")}Z`);
    const distance = Math.abs(readingTime - targetTime);
    if (distance < closestDistance) {
      closest = reading;
      closestDistance = distance;
    }
  }
  if (!closest || !Number.isFinite(closestDistance)) return null;
  return { value: closest.value, offsetSeconds: Math.round(closestDistance / 1000) };
}

function SampleRail({ sample, metrics, rawReading, focused, onFocus }: { sample: SimulationResult["points"][number]; metrics: SimulationResult["metrics"]; rawReading: ReturnType<typeof closestRawReading>; focused: ChartSeriesKey | null; onFocus: (key: ChartSeriesKey | null) => void }) {
  const stages = [
    { key: "reference" as const, title: "Referensi grid", description: "Suhu setelah preprocessing", value: sample.reference },
    { key: "noisy" as const, title: "Tambah noise", description: "Referensi + gangguan Gaussian", value: sample.noisy },
    { key: "movingAverage" as const, title: "Moving Average", description: "Rata-rata jendela berjalan", value: sample.movingAverage },
    { key: "butterworth" as const, title: "Butterworth", description: "Low-pass zero-phase", value: sample.butterworth },
  ];
  return (
    <div className="sample-rail-area">
      <div className="sample-rail-label"><span>Alur sampel dari raw ke evaluasi</span><span>#{sample.index + 1} · {formatElapsed(sample.elapsedSeconds)} sejak awal segmen</span></div>
      <div className="sample-rail">
        <div className="rail-stage-static">
          <span className="rail-stage-dot raw-stage-dot" />
          <span className="rail-stage-copy"><strong>Raw valid terdekat</strong><small>{rawReading ? `${formatElapsed(rawReading.offsetSeconds)} dari waktu grid` : "Tidak ada bacaan raw di segmen ini"}</small></span>
          <span className="rail-value">{rawReading ? `${formatNumber(rawReading.value, 2)} °C` : "—"}</span>
        </div>
        {stages.map((stage) => <button type="button" key={stage.key} className={`rail-stage ${focused === stage.key ? "rail-stage-active" : ""}`} onClick={() => onFocus(focused === stage.key ? null : stage.key)} aria-pressed={focused === stage.key}>
          <span className="rail-stage-dot" /><span className="rail-stage-copy"><strong>{stage.title}</strong><small>{stage.description}</small></span><span className="rail-value">{formatNumber(stage.value, 2)} °C</span>
        </button>)}
        <div className="rail-stage-evaluation"><span className="rail-stage-dot evaluation-dot" /><span className="rail-stage-copy"><strong>Evaluasi</strong><small>RMSE {formatNumber(metrics.butterworth.rmse, 3)} °C · SNR {formatNumber(metrics.butterworth.snrDb, 2)} dB · retensi {formatNumber(metrics.butterworth.changeRetentionPct, 1)}%</small></span></div>
      </div>
      <p className="rail-note">Raw valid terdekat dipilih berdasarkan waktu; jaraknya ditampilkan karena pembacaan tidak selalu tepat di waktu grid. Referensi grid adalah sinyal bersih hasil preprocessing dan interpolasi.</p>
    </div>
  );
}

function SimulationControls({
  params,
  onChange,
  maxSamples,
  moteId,
  userEmail,
  onSave,
  savedRuns,
  savedRunsStatus,
  saveName,
  onSaveName,
  saveState,
  onLoadRun,
}: {
  params: SimulationParameters;
  onChange: (update: Partial<SimulationParameters>) => void;
  maxSamples: number;
  moteId: number;
  userEmail?: string;
  onSave: () => void;
  savedRuns: SavedRun[];
  savedRunsStatus: SavedRunsStatus;
  saveName: string;
  onSaveName: (value: string) => void;
  saveState: { message: string; isError: boolean };
  onLoadRun: (run: SavedRun) => void;
}) {
  const nyquist = 0.5 / params.samplingIntervalSeconds;
  return (
    <aside className="control-bench" aria-labelledby="control-title">
      <div className="control-heading"><div className="control-icon"><SlidersHorizontal size={17} /></div><div><h3 id="control-title">Atur simulasi</h3><p>Hasil grafik berubah langsung saat nilai diubah.</p></div></div>
      <div className="control-grid">
        <label className="control-field"><span>Interval sampling</span><span className="field-with-unit"><input type="number" min="31" max="300" step="1" value={params.samplingIntervalSeconds} onChange={(event) => onChange({ samplingIntervalSeconds: Math.max(31, Math.min(300, Number(event.target.value) || 31)) })} /><small>detik</small></span><small className="field-help">Referensi tersedia mulai dari grid 31 detik.</small></label>
        <label className="control-field"><span>Jumlah sampel</span><span className="field-with-unit"><input type="number" min="18" max={maxSamples} value={Math.min(params.sampleCount, maxSamples)} onChange={(event) => onChange({ sampleCount: Math.max(18, Math.min(maxSamples, Number(event.target.value) || 18)) })} /><small>/ {integerFormat.format(maxSamples)}</small></span><small className="field-help">Jumlah aktual menyesuaikan panjang segmen.</small></label>
        <label className="control-field"><span>Simpangan baku noise</span><span className="range-label"><input type="range" min="0" max="2" step="0.1" value={params.noiseStdDevC} onChange={(event) => onChange({ noiseStdDevC: Number(event.target.value) })} /><b>{formatNumber(params.noiseStdDevC, 1)} °C</b></span><small className="field-help">Asumsi gangguan Gaussian, bukan spesifikasi sensor.</small></label>
        <label className="control-field"><span>Seed noise</span><input type="number" min="0" step="1" value={params.seed} onChange={(event) => onChange({ seed: Math.max(0, Number(event.target.value) || 0) })} /><small className="field-help">Seed yang sama menghasilkan gangguan yang sama.</small></label>
        <label className="control-field"><span>Jendela Moving Average</span><select value={params.movingAverageWindow} onChange={(event) => onChange({ movingAverageWindow: Number(event.target.value) })}><option value={3}>3 sampel</option><option value={5}>5 sampel</option><option value={7}>7 sampel</option><option value={9}>9 sampel</option></select><small className="field-help">Jendela besar lebih halus, tetapi bisa meredam perubahan.</small></label>
        <label className="control-field"><span>Cutoff Butterworth</span><span className="field-with-unit"><input type="number" min="0.0001" max={Math.max(0.0002, nyquist * 0.92)} step="0.0001" value={params.butterworthCutoffHz} onChange={(event) => onChange({ butterworthCutoffHz: Math.min(nyquist * 0.92, Math.max(0.0001, Number(event.target.value) || 0.0001)) })} /><small>Hz</small></span><small className="field-help">Harus di bawah Nyquist: {formatNumber(nyquist, 5)} Hz.</small></label>
        <label className="control-field"><span>Orde Butterworth</span><select value={params.butterworthOrder} onChange={(event) => onChange({ butterworthOrder: Number(event.target.value) as 2 | 4 })}><option value={2}>Orde 2</option><option value={4}>Orde 4</option></select><small className="field-help">Orde lebih tinggi memberi roll-off lebih tajam.</small></label>
      </div>
      <div className="save-simulation">
        <label htmlFor="run-name">Nama simulasi <span>(opsional)</span></label>
        <input id="run-name" value={saveName} onChange={(event) => onSaveName(event.target.value)} maxLength={120} placeholder={`Perbandingan Mote ${moteId}`} />
        {userEmail ? <button className="button button-primary save-button" onClick={onSave}><Save size={16} /> Simpan hasil</button> : <Link className="button button-primary save-button" href="/auth?next=%2F%23simulasi"><Save size={16} /> Masuk untuk menyimpan</Link>}
        {saveState.message && <p className={saveState.isError ? "form-error" : "form-success"} role="status">{saveState.message}</p>}
      </div>
      <div className="saved-run-list">
        <div className="saved-run-heading"><strong>Riwayat akun</strong>{userEmail && (savedRunsStatus === "ready" || savedRuns.length > 0) && <span>{savedRuns.length} terbaru</span>}</div>
        {userEmail && savedRunsStatus === "error" && <p className="form-error" role="alert">Riwayat simulasi gagal dimuat. Periksa koneksi Anda, lalu muat ulang halaman.</p>}
        {!userEmail && <p>Masuk untuk melihat simulasi yang pernah disimpan.</p>}
        {userEmail && savedRunsStatus === "loading" && <p>Memuat riwayat simulasi…</p>}
        {userEmail && savedRunsStatus === "ready" && savedRuns.length === 0 && <p>Belum ada simulasi tersimpan. Hasil pertama bisa disimpan di atas.</p>}
        {savedRuns.map((run) => <button className="saved-run" key={run.id} onClick={() => onLoadRun(run)}>
          <span><strong>{run.name}</strong><small>{formatDate(run.created_at)} · Mote {String(run.parameters.moteId ?? "?")}</small></span><span className="saved-run-metric">{formatNumber(run.metrics.butterworth?.rmse, 3)}°</span>
        </button>)}
      </div>
    </aside>
  );
}

function FormulaBlock({ label, caption, children }: { label: string; caption: string; children: ReactNode }) {
  return <figure className="formula-block"><div className="formula-expression" role="math" aria-label={label}>{children}</div><figcaption>{caption}</figcaption></figure>;
}

export default function SignalDashboard() {
  const { user, profile, loading, kicked, kickNoticeReady } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!kickNoticeReady) return;
    if (kicked) {
      router.replace("/kicked");
      return;
    }
    if (loading || (user && profile)) return;
    const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    router.replace(`/auth?next=${encodeURIComponent(next)}`);
  }, [kickNoticeReady, kicked, loading, profile, router, user]);

  if (!kickNoticeReady || kicked || loading || !user || !profile) return <LoadingDashboard />;
  return <DashboardContent />;
}

function DashboardContent() {
  const { scrollTo } = useSmoothScroll();
  const { user, profile, client } = useAuth();
  const visibleSections = profile?.role === "super_admin" ? adminDashboardSections : dashboardSections;
  const [data, setData] = useState<IntelLabData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [moteId, setMoteId] = useState(2);
  const [processMoteId, setProcessMoteId] = useState(2);
  const [params, setParams] = useState(DEFAULT_PARAMETERS);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [visible, setVisible] = useState<Record<ChartSeriesKey, boolean>>({ reference: true, noisy: true, movingAverage: true, butterworth: true });
  const [focused, setFocused] = useState<ChartSeriesKey | null>(null);
  const [saveName, setSaveName] = useState("");
  const [saveState, setSaveState] = useState({ message: "", isError: false });
  const [savedRuns, setSavedRuns] = useState<SavedRun[]>([]);
  const [savedRunsOwner, setSavedRunsOwner] = useState<string | null>(null);
  const [savedRunsFailedFor, setSavedRunsFailedFor] = useState<string | null>(null);
  const [reloadRuns, setReloadRuns] = useState(0);
  const [activeSection, setActiveSection] = useState<DashboardSectionId>("simulasi");

  useEffect(() => {
    if (!data) return;
    const sections = visibleSections
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);
    const syncFromHash = () => {
      const hash = window.location.hash.slice(1);
      if (visibleSections.some((section) => section.id === hash)) setActiveSection(hash as DashboardSectionId);
    };
    syncFromHash();
    const initialHash = window.location.hash.slice(1);
    if (visibleSections.some((section) => section.id === initialHash)) {
      window.requestAnimationFrame(() => scrollTo(`#${initialHash}`));
    }

    const observer = new IntersectionObserver((entries) => {
      const current = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top)[0];
      if (current) setActiveSection(current.target.id as DashboardSectionId);
    }, { rootMargin: "-110px 0px -66% 0px" });

    sections.forEach((section) => observer.observe(section));
    window.addEventListener("hashchange", syncFromHash);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, [data, profile?.role, scrollTo, visibleSections]);

  useEffect(() => {
    loadIntelLabData().then(setData).catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Data tidak dapat dimuat."));
  }, []);

  const sensor = useMemo(() => data?.sensors.find((entry) => entry.moteId === moteId), [data, moteId]);
  const maxSamples = sensor ? availableSamples(sensor.points, params.samplingIntervalSeconds, data?.metadata.sampleIntervalSeconds ?? 31) : 0;
  const result = useMemo(() => sensor && sensor.points.length >= 18
    ? runSimulation(sensor.points, params, data?.metadata.sampleIntervalSeconds ?? 31)
    : null, [sensor, params, data]);
  const processSensor = useMemo(() => data?.sensors.find((entry) => entry.moteId === processMoteId), [data, processMoteId]);
  const processSampleCount = processSensor && data
    ? availableSamples(processSensor.points, params.samplingIntervalSeconds, data.metadata.sampleIntervalSeconds)
    : 0;
  const processResult = useMemo(() => {
    if (!processSensor || !data || processSampleCount < 18) return null;
    const allSamplesParams = { ...params, sampleCount: processSampleCount };
    return runSimulation(processSensor.points, allSamplesParams, data.metadata.sampleIntervalSeconds);
  }, [data, params, processSampleCount, processSensor]);

  useEffect(() => {
    if (!client || !user) return;
    let active = true;
    client.from("simulation_runs").select("id,name,parameters,metrics,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5).then(({ data: rows, error }) => {
      if (!active) return;
      if (error) {
        setSavedRunsFailedFor(user.id);
        return;
      }
      setSavedRuns((rows ?? []) as SavedRun[]);
      setSavedRunsOwner(user.id);
      setSavedRunsFailedFor(null);
    });
    return () => { active = false; };
  }, [client, user, reloadRuns]);

  if (!data) return loadError ? <main className="loading-page"><p className="form-error">{loadError}</p><p>Pastikan berkas <code>public/data/intel-lab.json</code> tersedia.</p></main> : <LoadingDashboard />;
  if (!sensor || !result) return <main className="loading-page"><p className="form-error">Sinyal untuk Mote {moteId} belum cukup panjang untuk menjalankan simulasi.</p><button className="button button-primary" onClick={() => setMoteId(2)}>Pilih Mote 2</button></main>;

  const pageData = data;
  const pageResult = result;
  const pageSensor = sensor;
  const activeSampleIndex = Math.min(selectedIndex, pageResult.points.length - 1);
  const sample = pageResult.points[activeSampleIndex];
  const rawReading = closestRawReading(pageSensor, sample.elapsedSeconds);
  const sensorsWithData = pageData.sensors.filter((entry) => entry.sampleCount > 0);
  const visibleSavedRuns = user && savedRunsOwner === user.id ? savedRuns : [];
  const savedRunsStatus: SavedRunsStatus = user && savedRunsFailedFor === user.id ? "error" : user && savedRunsOwner === user.id ? "ready" : "loading";
  function changeParams(update: Partial<SimulationParameters>) {
    setParams((current) => {
      const next = { ...current, ...update };
      if (update.samplingIntervalSeconds !== undefined) next.butterworthCutoffHz = Math.min(next.butterworthCutoffHz, 0.46 / next.samplingIntervalSeconds);
      return next;
    });
  }

  async function saveSimulation(resultToSave: SimulationResult, moteToSave: number, paramsToSave: SimulationParameters, name: string) {
    if (!client || !user) return;
    setSaveState({ message: "Menyimpan…", isError: false });
    const metrics = {
      noisy: resultToSave.metrics.noisy,
      movingAverage: resultToSave.metrics.movingAverage,
      butterworth: resultToSave.metrics.butterworth,
    };
    const parameters = { ...paramsToSave, moteId: moteToSave, effectiveSampleCount: resultToSave.points.length };
    const { error } = await client.from("simulation_runs").insert({
      user_id: user.id,
      name: name.trim() || `Perbandingan Mote ${moteToSave}`,
      parameters,
      metrics,
    });
    if (error) setSaveState({ message: "Hasil belum tersimpan. Coba lagi setelah memastikan koneksi Supabase aktif.", isError: true });
    else {
      setSaveState({ message: "Hasil simulasi berhasil disimpan ke akun Anda.", isError: false });
      setSaveName("");
      setReloadRuns((count) => count + 1);
    }
  }

  function loadSavedRun(run: SavedRun) {
    const stored = run.parameters;
    const nextMote = Number(stored.moteId);
    const interval = Math.max(31, Math.min(300, Number(stored.samplingIntervalSeconds) || DEFAULT_PARAMETERS.samplingIntervalSeconds));
    const cutoff = Math.max(0.0001, Math.min(Number(stored.butterworthCutoffHz) || DEFAULT_PARAMETERS.butterworthCutoffHz, 0.46 / interval));
    if (Number.isFinite(nextMote) && pageData.sensors.some((entry) => entry.moteId === nextMote && entry.sampleCount > 0)) setMoteId(nextMote);
    setParams((current) => ({
      samplingIntervalSeconds: interval,
      sampleCount: Number(stored.sampleCount) || current.sampleCount,
      noiseStdDevC: Number(stored.noiseStdDevC) || 0,
      seed: Number(stored.seed) || 0,
      movingAverageWindow: Number(stored.movingAverageWindow) || current.movingAverageWindow,
      butterworthOrder: Number(stored.butterworthOrder) === 4 ? 4 : 2,
      butterworthCutoffHz: cutoff,
    }));
    setSaveState({ message: `Parameter “${run.name}” dimuat.`, isError: false });
    scrollTo("#simulasi");
  }

  const averageSummary = data.summaries.find((entry) => entry.method === "Moving Average");
  const butterSummary = data.summaries.find((entry) => entry.method === "Butterworth Low-Pass");

  return (
    <>
      <header className="topbar">
        <a href="#atas" className="brand-lockup" aria-label="Meja Ukur, kembali ke awal"><span className="brand-mark"><Activity size={18} /></span><span>meja<span>ukur</span></span></a>
        <nav className="main-nav" aria-label="Navigasi utama">{visibleSections.map(({ id, label }) => <a key={id} href={`#${id}`} aria-current={activeSection === id ? "location" : undefined} onClick={() => setActiveSection(id)}>{label}</a>)}</nav>
        <div className="topbar-account">{user ? <><span className="account-email">{profile?.username ?? "Akun aktif"}</span><span className={`role-badge${profile?.role === "super_admin" ? " role-badge-admin" : ""}`}>{profile?.role === "super_admin" ? "Super admin" : "User"}</span></> : null}<HeaderActions /></div>
      </header>

      <main id="atas" className="page-shell">
        <section className="intro-block">
          <div className="intro-copy"><h1>Satu bacaan suhu.<br /><span>Lima tahap pemrosesan.</span></h1><p>Ikuti bagaimana sinyal sensor Intel Lab dibersihkan, diberi noise, lalu disaring. Ubah parameter dan lihat pengaruhnya langsung.</p></div>
          <div className="intro-proof"><div className="proof-icon"><Thermometer size={19} /></div><div><strong>{data.metadata.processedSensorCount} dari {data.metadata.sensorCount} mote</strong><span>dapat disimulasikan dengan data tersedia</span></div><a href="#simulasi" aria-label="Mulai simulasi">Mulai <ArrowUpRight size={15} /></a></div>
        </section>

        <section className="workbench-section" id="simulasi" aria-labelledby="workbench-title">
          <div className="workbench-title-row"><div><h2 id="workbench-title">Sinyal di meja ukur</h2><p>Noise yang sama diberikan ke kedua filter agar perbandingannya adil.</p></div><span className="live-indicator"><span /> dihitung langsung</span></div>
          <div className="workbench-grid">
            <div className="signal-bench">
              <div className="plot-heading"><label htmlFor="mote-select">Sensor yang diamati</label><select id="mote-select" value={moteId} onChange={(event) => { setMoteId(Number(event.target.value)); setSelectedIndex(0); setFocused(null); }}>
                {sensorsWithData.map((entry) => <option key={entry.moteId} value={entry.moteId}>Mote {entry.moteId} · {entry.sampleCount} sampel</option>)}
              </select><span>{pageResult.points.length} sampel · tiap {params.samplingIntervalSeconds} detik</span></div>
              <div className="plot-legend" role="group" aria-label="Tampilkan garis grafik">
                {signalSeries.map((entry) => <button key={entry.key} type="button" aria-pressed={visible[entry.key]} className={visible[entry.key] ? "legend-active" : "legend-off"} onClick={() => setVisible((current) => ({ ...current, [entry.key]: !current[entry.key] }))}><span className={`legend-line ${entry.key}`} />{entry.label}</button>)}
              </div>
              <SignalPlot points={pageResult.points} selectedIndex={activeSampleIndex} visible={visible} emphasis={focused} />
              <div className="sample-scrubber"><label htmlFor="sample-position">Pilih titik sampel <span>{sample.index + 1} / {pageResult.points.length}</span></label><input id="sample-position" type="range" min="0" max={pageResult.points.length - 1} value={activeSampleIndex} onChange={(event) => setSelectedIndex(Number(event.target.value))} /><div><span>awal segmen</span><span>{formatElapsed(pageResult.points[pageResult.points.length - 1].elapsedSeconds)} data</span></div></div>
              <SampleRail sample={sample} metrics={pageResult.metrics} rawReading={rawReading} focused={focused} onFocus={setFocused} />
            </div>
            <SimulationControls
              params={params}
              onChange={changeParams}
              maxSamples={Math.max(18, maxSamples)}
              moteId={moteId}
              userEmail={user?.email}
              onSave={() => saveSimulation(pageResult, pageSensor.moteId, params, saveName)}
              savedRuns={visibleSavedRuns}
              savedRunsStatus={savedRunsStatus}
              saveName={saveName}
              onSaveName={setSaveName}
              saveState={saveState}
              onLoadRun={loadSavedRun}
            />
          </div>
        </section>

        <InfoSection id="data" title="Dari pembacaan sensor ke dataset analisis" copy="Dataset Intel Lab merekam suhu, kelembapan, cahaya, dan tegangan. Projek ini mengambil kolom suhu dari mote 1–54 pada rentang tanggal yang tersedia.">
          <div className="dataset-ledger">
            <div><span>Baris sensor dalam cakupan</span><strong>{integerFormat.format(data.metadata.sourceRows)}</strong></div>
            <div><span>Di luar rentang analisis 0–50 °C</span><strong className="ledger-alert">{integerFormat.format(data.metadata.rejectedTemperatureRows)} <small>({formatNumber(data.metadata.rejectedTemperaturePct, 2)}%)</small></strong></div>
            <div><span>Suhu bisa diproses</span><strong>{data.metadata.processedSensorCount} <small>/ {data.metadata.sensorCount} mote</small></strong></div>
            <div><span>Grid maksimum</span><strong>{data.metadata.maxSamplesPerSensor} <small>sampel · 31 detik</small></strong></div>
          </div>
          <div className="raw-comparison-block">
            <div className="raw-comparison-copy"><h3>Pengukuran tidak datang tepat setiap 31 detik</h3><p>Grafik membandingkan pembacaan mentah yang valid dengan sinyal pada grid analisis untuk sensor yang dipilih. Garis teal diinterpolasi linear di antara timestamp terdekat.</p><div className="raw-legend"><span><i className="raw-legend-dot" /> pembacaan mentah valid</span><span><i className="raw-legend-line" /> grid setelah preprocessing</span></div><p className="caution-note">Batas 0–50 °C adalah aturan analisis projek, bukan jaminan bahwa nilai di luarnya pasti kerusakan sensor. Pola nilai ekstrem dicatat untuk audit, tetapi penyebabnya tidak dapat dipastikan dari dataset saja.</p></div>
            <div className="raw-chart-area"><div className="raw-chart-title"><span>Mote {moteId} · {sensor.rawPoints.length} pengukuran valid di segmen</span><span>{sensor.points.length} titik grid</span></div><RawComparisonChart points={sensor.points} rawPoints={sensor.rawPoints} /><p className="chart-footnote">Pada Mote 2, {integerFormat.format(data.sensors.find((entry) => entry.moteId === 2)?.rawUniqueSamples ?? 0)} timestamp mentah valid dipetakan ke 754 titik grid. {integerFormat.format(data.sensors.find((entry) => entry.moteId === 2)?.interpolatedSamples ?? 0)} timestamp grid tidak sama persis dengan timestamp mentah—angka ini bukan jumlah paket yang hilang.</p></div>
          </div>
          <SensorQualityTable sensors={data.sensors} />
          <div className="preprocess-steps"><div><span className="step-index">A</span><h3>Bersihkan</h3><p>Buang suhu kosong, tidak numerik, atau di luar batas analisis. Timestamp ganda digabung.</p></div><div><span className="step-index">B</span><h3>Pilih segmen</h3><p>Ambil run kontigu terpanjang agar jeda panjang tidak disambung dengan interpolasi yang menyesatkan.</p></div><div><span className="step-index">C</span><h3>Susun ulang waktu</h3><p>Resample tiap 31 detik; nilai di antara pengukuran valid dihitung dengan interpolasi linear.</p></div></div>
          <p className="data-note"><Database size={15} /> Periode analisis: {data.metadata.analysisPeriod}. Referensi yang dipakai simulator adalah hasil preprocessing ini, bukan suhu fisik yang diketahui benar.</p>
        </InfoSection>

        <InfoSection id="proses" title="Gangguan dibuat terkontrol, lalu dua filter dibandingkan" copy="Tujuannya menguji seberapa jauh filter meredam noise dan apa dampaknya terhadap perubahan suhu yang ingin dipertahankan.">
          <div className="process-mote-control">
            <div><label htmlFor="process-mote-select">Lihat grafik mote</label><p>Pilih Mote 1–54. Grafik memakai semua sampel yang tersedia dan parameter filter aktif.</p></div>
            <select id="process-mote-select" value={processMoteId} onChange={(event) => setProcessMoteId(Number(event.target.value))}>
              {Array.from({ length: data.metadata.sensorCount }, (_, index) => index + 1).map((id) => {
                const entry = data.sensors.find((candidate) => candidate.moteId === id);
                const count = entry ? availableSamples(entry.points, params.samplingIntervalSeconds, data.metadata.sampleIntervalSeconds) : 0;
                const unavailable = count < 18;
                const status = !entry || count === 0 ? "data suhu tidak tersedia" : count < 18 ? `hanya ${count} sampel; minimal 18` : `${count} sampel`;
                return <option key={id} value={id} disabled={unavailable}>Mote {id} · {status}</option>;
              })}
            </select>
          </div>
          <SignalFlowDiagram noiseLabel={`Gaussian · σ ${formatNumber(data.metadata.defaultNoiseStdDevC, 1)} °C`} />
          {!processResult && <p className="process-empty-state" role="status">Mote {processMoteId} belum memiliki sedikitnya 18 sampel suhu yang valid untuk menggambar hasil kedua filter. Pilih mote lain pada daftar.</p>}
          <div className="method-explainers">
            <motion.article className="method-explainer" whileHover={{ y: -3, boxShadow: "0 10px 24px rgba(23, 59, 54, 0.1)" }} transition={{ type: "tween", duration: 0.18, ease: "easeOut" }}>
              <div className="method-explainer-top"><span className="method-dot method-average" /><h3>Moving Average</h3></div>
              <p>Mengganti tiap titik dengan rata-rata beberapa sampel di sekitarnya. Mudah dipahami, tetapi jendela yang besar bisa meratakan perubahan yang cepat.</p>
              {processResult && <FilterMethodPreview points={processResult.points} method="movingAverage" moteId={processMoteId} />}
              <FormulaBlock label="y n sama dengan satu per M dikali jumlah x ekstensi n tambah k" caption={`M adalah lebar jendela (${params.movingAverageWindow} sampel, sekitar ${formatElapsed(params.movingAverageWindow * params.samplingIntervalSeconds)}). Di batas sinyal, nilai ujung diulang.`}>
                <math display="block"><mrow><mi>y</mi><mo>[</mo><mi>n</mi><mo>]</mo><mo>=</mo><mfrac><mn>1</mn><mi>M</mi></mfrac><munderover><mo>∑</mo><mrow><mi>k</mi><mo>=</mo><mo>−</mo><mi>L</mi></mrow><mi>R</mi></munderover><msub><mi>x</mi><mi>ext</mi></msub><mo>[</mo><mi>n</mi><mo>+</mo><mi>k</mi><mo>]</mo></mrow></math>
                <math display="block"><mrow><mi>L</mi><mo>=</mo><mo>⌊</mo><mfrac><mi>M</mi><mn>2</mn></mfrac><mo>⌋</mo><mo>,</mo><mspace width="0.8em" /><mi>R</mi><mo>=</mo><mi>M</mi><mo>−</mo><mn>1</mn><mo>−</mo><mi>L</mi></mrow></math>
              </FormulaBlock>
            </motion.article>
            <motion.article className="method-explainer" whileHover={{ y: -3, boxShadow: "0 10px 24px rgba(23, 59, 54, 0.1)" }} transition={{ type: "tween", duration: 0.18, ease: "easeOut" }}>
              <div className="method-explainer-top"><span className="method-dot method-butterworth" /><h3>Butterworth low-pass</h3></div>
              <p>Melewatkan perubahan lambat dan meredam komponen frekuensi tinggi. Implementasi proyek menyaring maju-mundur agar fase sinyal tetap nol.</p>
              {processResult && <FilterMethodPreview points={processResult.points} method="butterworth" moteId={processMoteId} />}
              <FormulaBlock label="Persamaan bagian Butterworth orde dua: transformasi cutoff, faktor kualitas, koefisien pembilang, dan koefisien penyebut" caption={`Default: orde ${params.butterworthOrder}, cutoff ${formatNumber(params.butterworthCutoffHz, 3)} Hz. Bagian orde dua disusun berurutan untuk orde empat.`}>
                <math display="block"><mrow><mi>k</mi><mo>=</mo><mi>tan</mi><mo>(</mo><mi>π</mi><mfrac><msub><mi>f</mi><mi>c</mi></msub><msub><mi>f</mi><mi>s</mi></msub></mfrac><mo>)</mo></mrow></math>
                <math display="block"><mrow><msub><mi>Q</mi><mi>r</mi></msub><mo>=</mo><mfrac><mn>1</mn><mrow><mn>2</mn><mi>sin</mi><mo>(</mo><mfrac><mrow><mo>(</mo><mn>2</mn><mi>r</mi><mo>+</mo><mn>1</mn><mo>)</mo><mi>π</mi></mrow><mrow><mn>2</mn><mi>N</mi></mrow></mfrac><mo>)</mo></mrow></mfrac></mrow></math>
                <math display="block"><mrow><mi>D</mi><mo>=</mo><mn>1</mn><mo>+</mo><mfrac><mi>k</mi><mi>Q</mi></mfrac><mo>+</mo><msup><mi>k</mi><mn>2</mn></msup></mrow></math>
                <math display="block"><mrow><msub><mi>b</mi><mn>0</mn></msub><mo>=</mo><msub><mi>b</mi><mn>2</mn></msub><mo>=</mo><mfrac><msup><mi>k</mi><mn>2</mn></msup><mi>D</mi></mfrac><mo>,</mo><mspace width="0.4em" /><msub><mi>b</mi><mn>1</mn></msub><mo>=</mo><mfrac><mrow><mn>2</mn><msup><mi>k</mi><mn>2</mn></msup></mrow><mi>D</mi></mfrac></mrow></math>
                <math display="block"><mrow><msub><mi>a</mi><mn>1</mn></msub><mo>=</mo><mfrac><mrow><mn>2</mn><mo>(</mo><msup><mi>k</mi><mn>2</mn></msup><mo>−</mo><mn>1</mn><mo>)</mo></mrow><mi>D</mi></mfrac><mo>,</mo><mspace width="0.4em" /><msub><mi>a</mi><mn>2</mn></msub><mo>=</mo><mfrac><mrow><mn>1</mn><mo>−</mo><mfrac><mi>k</mi><mi>Q</mi></mfrac><mo>+</mo><msup><mi>k</mi><mn>2</mn></msup></mrow><mi>D</mi></mfrac></mrow></math>
              </FormulaBlock>
            </motion.article>
            <motion.article className="method-explainer noise-explainer" whileHover={{ y: -3, boxShadow: "0 10px 24px rgba(23, 59, 54, 0.1)" }} transition={{ type: "tween", duration: 0.18, ease: "easeOut" }}>
              <div className="method-explainer-top"><span className="method-dot method-noisy" /><h3>Noise Gaussian</h3></div>
              <p>Setiap sampel mendapat gangguan acak dari distribusi normal dengan rata-rata 0 °C dan simpangan baku yang bisa diubah. Noise yang sama masuk ke kedua filter.</p>
              <FormulaBlock label="Sinyal noisy sama dengan referensi ditambah gangguan epsilon; epsilon mengikuti distribusi normal dengan rata-rata nol dan variansi sigma kuadrat" caption={`ε diambil dari distribusi normal. Simpangan baku saat ini ${formatNumber(params.noiseStdDevC, 1)} °C; ini asumsi simulasi, bukan pengukuran noise sensor.`}>
                <math display="block"><mrow><msub><mi>x</mi><mi>noisy</mi></msub><mo>[</mo><mi>n</mi><mo>]</mo><mo>=</mo><msub><mi>x</mi><mi>ref</mi></msub><mo>[</mo><mi>n</mi><mo>]</mo><mo>+</mo><mi>ε</mi><mo>[</mo><mi>n</mi><mo>]</mo></mrow></math>
                <math display="block"><mrow><mi>ε</mi><mo>∼</mo><mi>𝒩</mi><mo>(</mo><mn>0</mn><mo>,</mo><msup><mi>σ</mi><mn>2</mn></msup><mo>)</mo></mrow></math>
              </FormulaBlock>
            </motion.article>
          </div>
        </InfoSection>

        <InfoSection id="evaluasi" title="Filter terbaik harus menjaga dua hal" copy="RMSE dan SNR menilai kedekatan ke referensi; metrik perubahan membantu melihat apakah gerak suhu ikut terhapus.">
          <ResultsStrip result={pageResult} moteId={moteId} />
          <div className="evaluation-layout">
            <div className="evaluation-definitions">
              <FormulaBlock label="RMSE adalah akar dari rata-rata kuadrat selisih keluaran y dan referensi x ref" caption="RMSE merangkum error suhu per sampel; makin kecil berarti hasil makin dekat ke referensi. Satuan: °C.">
                <math display="block"><mrow><mi>RMSE</mi><mo>=</mo><msqrt><mrow><mfrac><mn>1</mn><mi>N</mi></mfrac><munderover><mo>∑</mo><mrow><mi>n</mi><mo>=</mo><mn>0</mn></mrow><mrow><mi>N</mi><mo>−</mo><mn>1</mn></mrow></munderover><msup><mrow><mo>(</mo><mi>y</mi><mo>[</mo><mi>n</mi><mo>]</mo><mo>−</mo><msub><mi>x</mi><mi>ref</mi></msub><mo>[</mo><mi>n</mi><mo>]</mo><mo>)</mo></mrow><mn>2</mn></msup></mrow></msqrt></mrow></math>
              </FormulaBlock>
              <FormulaBlock label="SNR dalam desibel sama dengan sepuluh kali logaritma basis sepuluh variansi referensi dibagi mean squared error" caption="Daya sinyal dihitung sebagai variansi referensi terhadap rata-ratanya; daya error adalah MSE hasil terhadap referensi.">
                <math display="block"><mrow><mi>SNR</mi><mo>[</mo><mi>dB</mi><mo>]</mo><mo>=</mo><mn>10</mn><msub><mi>log</mi><mn>10</mn></msub></mrow></math>
                <math display="block"><mrow><mo>(</mo><mfrac><mrow><mi>Var</mi><mo>(</mo><msub><mi>x</mi><mi>ref</mi></msub><mo>)</mo></mrow><mrow><mi>MSE</mi><mo>(</mo><mi>y</mi><mo>,</mo><msub><mi>x</mi><mi>ref</mi></msub><mo>)</mo></mrow></mfrac><mo>)</mo></mrow></math>
              </FormulaBlock>
              <FormulaBlock label="RMSE perubahan adalah akar dari rata-rata kuadrat selisih perubahan keluaran dan perubahan referensi" caption="Δx dan Δy adalah beda dua sampel bertetangga. Metrik ini mengukur distorsi perubahan suhu, bukan hanya levelnya.">
                <math display="block"><mrow><msub><mi>RMSE</mi><mi>Δ</mi></msub><mo>=</mo><msqrt><mrow><mfrac><mn>1</mn><mrow><mi>N</mi><mo>−</mo><mn>1</mn></mrow></mfrac><munderover><mo>∑</mo><mrow><mi>n</mi><mo>=</mo><mn>0</mn></mrow><mrow><mi>N</mi><mo>−</mo><mn>2</mn></mrow></munderover><msup><mrow><mo>(</mo><mi>Δ</mi><mi>y</mi><mo>[</mo><mi>n</mi><mo>]</mo><mo>−</mo><mi>Δ</mi><msub><mi>x</mi><mi>ref</mi></msub><mo>[</mo><mi>n</mi><mo>]</mo><mo>)</mo></mrow><mn>2</mn></msup></mrow></msqrt></mrow></math>
                <math display="block"><mrow><mi>Δ</mi><mi>x</mi><mo>[</mo><mi>n</mi><mo>]</mo><mo>=</mo><mi>x</mi><mo>[</mo><mi>n</mi><mo>+</mo><mn>1</mn><mo>]</mo><mo>−</mo><mi>x</mi><mo>[</mo><mi>n</mi><mo>]</mo></mrow></math>
              </FormulaBlock>
              <FormulaBlock label="Retensi perubahan persen sama dengan seratus kali kovariansi perubahan referensi dengan perubahan keluaran dibagi variansi perubahan referensi" caption="100% berarti perubahan keluaran bergerak sebanding dengan referensi; tafsirkan bersama RMSE perubahan dan korelasi.">
                <math display="block"><mrow><mi>Retensi</mi><mo>=</mo><mn>100</mn><mo>%</mo><mo>×</mo><mfrac><mrow><mi>Cov</mi><mo>(</mo><mi>Δ</mi><msub><mi>x</mi><mi>ref</mi></msub><mo>,</mo><mi>Δ</mi><mi>y</mi><mo>)</mo></mrow><mrow><mi>Var</mi><mo>(</mo><mi>Δ</mi><msub><mi>x</mi><mi>ref</mi></msub><mo>)</mo></mrow></mfrac></mrow></math>
              </FormulaBlock>
              <p className="reading-rule"><strong>Cara membaca hasil:</strong> cari RMSE rendah dan SNR tinggi, lalu periksa apakah retensi dan pola perubahan masih masuk akal. Tidak ada satu angka yang menceritakan semuanya.</p>
            </div>
            <motion.div className="aggregate-results" whileHover={{ y: -2, boxShadow: "0 10px 24px rgba(23, 59, 54, 0.1)" }} transition={{ type: "tween", duration: 0.18, ease: "easeOut" }}>
              <div className="aggregate-title"><h3>Eksperimen default seluruh sensor</h3><span>Rata-rata · {data.metadata.processedSensorCount} mote</span></div>
              <EvaluationTable summaries={data.summaries} />
              <div className="aggregate-reading"><ArrowDownRight size={16} /><p>Dengan pengaturan default, Butterworth menghasilkan RMSE rata-rata {formatNumber(butterSummary?.meanRmseC, 3)} °C dan SNR {formatNumber(butterSummary?.meanSnrDb, 2)} dB. Moving Average: {formatNumber(averageSummary?.meanRmseC, 3)} °C dan {formatNumber(averageSummary?.meanSnrDb, 2)} dB.</p></div>
            </motion.div>
          </div>
          <SweepTable rows={data.parameterSweep} edgeRows={data.edgeEffect} />
        </InfoSection>

        {profile?.role === "super_admin" && client && user && <InfoSection id="admin" title="Ruang kerja super admin" copy="Pengelolaan akun dan audit simulasi lintas pengguna.">
          <AdminOverview client={client} currentUserId={user.id} />
        </InfoSection>}

        <section className="closing-note"><div className="closing-icon"><Activity size={18} /></div><p><strong>Yang diuji di sini adalah metode pemrosesan.</strong> Referensi merupakan sinyal bersih hasil preprocessing, sementara gangguan Gaussian dibangkitkan di dalam simulasi. Hasil tidak membuktikan kondisi atau akurasi fisik sensor.</p><a href="#simulasi">Kembali ke simulasi <ArrowUpRight size={15} /></a></section>
        <footer className="site-footer"><span>Meja Ukur · Simulasi filtering suhu Intel Lab</span><span>Data dan hasil simulasi ditampilkan lokal; riwayat akun disimpan di Supabase.</span></footer>
      </main>
    </>
  );
}
