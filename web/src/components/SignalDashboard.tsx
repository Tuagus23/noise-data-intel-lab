"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { Activity, ArrowDownRight, ArrowUpRight, Database, Filter, LogOut, Save, SlidersHorizontal, Thermometer, Waves } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ErrorPlot, RawComparisonChart, SignalPlot, signalSeries, type ChartSeriesKey } from "@/components/SignalCharts";
import { formatDate, formatElapsed, formatNumber, integerFormat } from "@/lib/format";
import { loadIntelLabData, type IntelLabData, type IntelSensor } from "@/lib/intel-data";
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

function HeaderActions() {
  const { client, loading, user } = useAuth();
  if (loading) return <span className="account-loading" aria-label="Memeriksa akun" />;
  if (!user) return <Link href="/auth?next=%2F%23simulasi" className="button button-quiet">Masuk untuk menyimpan</Link>;
  return <button className="button button-quiet" onClick={() => client?.auth.signOut()}><LogOut size={15} /> Keluar</button>;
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

function SweepTable({ rows }: { rows: IntelLabData["parameterSweep"] }) {
  const results = rows.filter((row) => row.method !== "Noisy baseline");
  return (
    <details className="sweep-details">
      <summary>Lihat uji parameter dan 30 ulangan noise</summary>
      <p>Setiap konfigurasi diuji memakai 30 seed berbeda. RMSE dan SNR dirata-ratakan pada 53 sensor per ulangan; simpangan baku menunjukkan variasi antarulangan. Pilihan di bawah ini bukan pemenang tunggal: baca akurasi bersama retensi perubahan.</p>
      <div className="table-wrap">
        <p className="table-scroll-hint">Geser tabel untuk melihat semua kolom.</p>
        <table className="data-table sweep-table">
          <thead><tr><th>Konfigurasi</th><th>RMSE rata-rata <span>(°C)</span></th><th>SD RMSE</th><th>SNR rata-rata <span>(dB)</span></th><th>Retensi perubahan</th></tr></thead>
          <tbody>{results.map((row) => <tr key={row.configuration}>
            <td>{row.method === "Moving Average" ? `Moving Average · ${row.windowSamples} sampel` : `Butterworth · orde ${row.order} · ${formatNumber(row.cutoffHz, 3)} Hz`}</td>
            <td>{formatNumber(row.meanRmseC, 3)}</td><td>{formatNumber(row.stdRmseC, 4)}</td><td>{formatNumber(row.meanSnrDb, 2)}</td><td>{formatNumber(row.meanChangeRetentionPct, 1)}%</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

function ResultsStrip({ result }: { result: SimulationResult }) {
  return (
    <div className="results-strip" aria-live="polite">
      <div className="results-strip-heading"><h3>Bagaimana hasil saat ini?</h3><span>Terhadap referensi hasil preprocessing</span></div>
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

function FormulaBlock({ formula, caption }: { formula: string; caption: string }) {
  return <div className="formula-block"><code>{formula}</code><p>{caption}</p></div>;
}

export default function SignalDashboard() {
  const { user, client } = useAuth();
  const [data, setData] = useState<IntelLabData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [moteId, setMoteId] = useState(2);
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

  useEffect(() => {
    loadIntelLabData().then(setData).catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Data tidak dapat dimuat."));
  }, []);

  const sensor = useMemo(() => data?.sensors.find((entry) => entry.moteId === moteId), [data, moteId]);
  const maxSamples = sensor ? availableSamples(sensor.points, params.samplingIntervalSeconds, data?.metadata.sampleIntervalSeconds ?? 31) : 0;
  const result = useMemo(() => sensor && sensor.points.length >= 18
    ? runSimulation(sensor.points, params, data?.metadata.sampleIntervalSeconds ?? 31)
    : null, [sensor, params, data]);

  useEffect(() => {
    if (!client || !user) return;
    let active = true;
    client.from("simulation_runs").select("id,name,parameters,metrics,created_at").order("created_at", { ascending: false }).limit(5).then(({ data: rows, error }) => {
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
    document.getElementById("simulasi")?.scrollIntoView({ behavior: "smooth" });
  }

  const averageSummary = data.summaries.find((entry) => entry.method === "Moving Average");
  const butterSummary = data.summaries.find((entry) => entry.method === "Butterworth Low-Pass");

  return (
    <>
      <header className="topbar">
        <a href="#atas" className="brand-lockup" aria-label="Meja Ukur, kembali ke awal"><span className="brand-mark"><Activity size={18} /></span><span>meja<span>ukur</span></span></a>
        <nav className="main-nav" aria-label="Navigasi utama"><a href="#data">Dataset</a><a href="#proses">Proses</a><a href="#evaluasi">Evaluasi</a><a href="#simulasi">Simulasi</a></nav>
        <div className="topbar-account">{user ? <span className="account-email">{user.email}</span> : null}<HeaderActions /></div>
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
              <ResultsStrip result={pageResult} />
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
          <div className="process-diagram" aria-label="Alur simulasi suhu">
            <div className="process-stage"><span className="process-symbol"><Thermometer size={19} /></span><strong>Referensi</strong><small>Suhu setelah preprocessing</small></div><span className="process-connector" />
            <div className="process-stage"><span className="process-symbol"><Waves size={19} /></span><strong>Tambah noise</strong><small>Gaussian · σ {formatNumber(data.metadata.defaultNoiseStdDevC, 1)} °C</small></div><span className="process-connector" />
            <div className="process-stage"><span className="process-symbol"><Filter size={19} /></span><strong>Dua filter</strong><small>MA dan Butterworth</small></div><span className="process-connector" />
            <div className="process-stage"><span className="process-symbol"><Activity size={19} /></span><strong>Evaluasi</strong><small>RMSE · SNR · perubahan</small></div>
          </div>
          <div className="method-explainers">
            <article className="method-explainer"><div className="method-explainer-top"><span className="method-dot method-average" /><h3>Moving Average</h3></div><p>Mengganti tiap titik dengan rata-rata beberapa sampel di sekitarnya. Mudah dipahami, tetapi jendela yang besar bisa meratakan perubahan yang cepat.</p><FormulaBlock formula="y[n] = (1 / M) Σ x[n − k]" caption={`Default: M = 5 sampel atau kira-kira ${formatElapsed(params.movingAverageWindow * params.samplingIntervalSeconds)} pada pengaturan simulasi.`} /></article>
            <article className="method-explainer"><div className="method-explainer-top"><span className="method-dot method-butterworth" /><h3>Butterworth low-pass</h3></div><p>Melewatkan perubahan lambat dan meredam komponen frekuensi tinggi. Implementasi proyek menyaring maju-mundur agar fase sinyal tetap nol.</p><FormulaBlock formula="k = tan(π f_c / f_s) · Q = 1/√2" caption={`Default: orde 2, cutoff ${formatNumber(params.butterworthCutoffHz, 3)} Hz. Periode skala cutoff sekitar ${formatElapsed(1 / params.butterworthCutoffHz)}.`} /></article>
            <article className="method-explainer noise-explainer"><div className="method-explainer-top"><span className="method-dot method-noisy" /><h3>Noise Gaussian</h3></div><p>Setiap sampel mendapat gangguan acak dari distribusi normal dengan rata-rata 0 °C dan simpangan baku yang bisa diubah. Noise yang sama masuk ke kedua filter.</p><FormulaBlock formula="x_noisy[n] = x_ref[n] + ε[n]" caption="ε ~ 𝒩(0, σ²). Nilai σ 0,5 °C adalah asumsi simulasi, bukan noise yang diukur pada mote Intel Lab." /></article>
          </div>
        </InfoSection>

        <InfoSection id="evaluasi" title="Filter terbaik harus menjaga dua hal" copy="RMSE dan SNR menilai kedekatan ke referensi; metrik perubahan membantu melihat apakah gerak suhu ikut terhapus.">
          <div className="evaluation-layout">
            <div className="evaluation-definitions">
              <FormulaBlock formula="RMSE = √[ (1/N) Σ (y[n] − x_ref[n])² ]" caption="RMSE rendah berarti selisih hasil terhadap referensi kecil. Satuannya °C." />
              <FormulaBlock formula="SNR = 10 log₁₀(P_sinyal / P_error)" caption="SNR lebih tinggi berarti daya variasi referensi lebih besar dibanding daya error." />
              <FormulaBlock formula="Retensi = 100 × cov(Δx_ref, Δy) / var(Δx_ref)" caption="100% berarti perubahan rata-rata sebanding; di atas atau di bawahnya tidak otomatis buruk atau baik. Periksa RMSE dan korelasi bersama-sama." />
              <p className="reading-rule"><strong>Cara membaca hasil:</strong> cari RMSE rendah dan SNR tinggi, lalu periksa apakah retensi dan pola perubahan masih masuk akal. Tidak ada satu angka yang menceritakan semuanya.</p>
            </div>
            <div className="aggregate-results"><div className="aggregate-title"><h3>Eksperimen default seluruh sensor</h3><span>Rata-rata · {data.metadata.processedSensorCount} mote</span></div><EvaluationTable summaries={data.summaries} /><div className="aggregate-reading"><ArrowDownRight size={16} /><p>Dengan pengaturan default, Butterworth menghasilkan RMSE rata-rata {formatNumber(butterSummary?.meanRmseC, 3)} °C dan SNR {formatNumber(butterSummary?.meanSnrDb, 2)} dB. Moving Average: {formatNumber(averageSummary?.meanRmseC, 3)} °C dan {formatNumber(averageSummary?.meanSnrDb, 2)} dB.</p></div></div>
          </div>
          <SweepTable rows={data.parameterSweep} />
        </InfoSection>

        <section className="closing-note"><div className="closing-icon"><Activity size={18} /></div><p><strong>Yang diuji di sini adalah metode pemrosesan.</strong> Referensi merupakan sinyal bersih hasil preprocessing, sementara gangguan Gaussian dibangkitkan di dalam simulasi. Hasil tidak membuktikan kondisi atau akurasi fisik sensor.</p><a href="#simulasi">Kembali ke simulasi <ArrowUpRight size={15} /></a></section>
        <footer className="site-footer"><span>Meja Ukur · Simulasi filtering suhu Intel Lab</span><span>Data dan hasil simulasi ditampilkan lokal; riwayat akun disimpan di Supabase.</span></footer>
      </main>
    </>
  );
}
