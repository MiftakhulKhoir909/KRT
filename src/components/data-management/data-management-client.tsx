"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Upload,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export type ExportFilterMode =
  | "none"
  | "year_optional"
  | "date_range"
  | "year_month";

export interface ExportCardDefinition {
  id: string;
  label: string;
  description: string;
  filterMode: ExportFilterMode;
  dateLabel: string | null;
}

export interface ImportInstructionView {
  kolom: string;
  wajib: string;
  keterangan: string;
  contoh: string;
}

export interface ImportCardDefinition {
  id: string;
  label: string;
  description: string;
  sheetName: string;
  headers: string[];
  instructions: ImportInstructionView[];
  notes: string[];
  templateFileName: string;
  exampleSheetName: string;
}

interface ImportPreviewRowView {
  rowNumber: number;
  status: "valid" | "invalid" | "duplicate";
  label: string;
  messages: string[];
}

interface ImportPreviewView {
  jenis: string;
  label: string;
  fileName: string;
  token: string;
  summary: {
    totalRows: number;
    validRows: number;
    invalidRows: number;
    duplicateRows: number;
  };
  rows: ImportPreviewRowView[];
  requiresPartialConfirmation: boolean;
  canImport: boolean;
}

interface ImportCommitRowView {
  rowNumber: number;
  label: string;
  outcome: "imported" | "skipped_duplicate" | "skipped_invalid";
  message: string;
}

interface ImportCommitResultView {
  jenis: string;
  label: string;
  fileName: string;
  summary: {
    totalRows: number;
    importedRows: number;
    skippedDuplicateRows: number;
    skippedInvalidRows: number;
  };
  rows: ImportCommitRowView[];
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

function yearOptions(currentYear: number): number[] {
  const years = new Set<number>();
  for (let offset = -5; offset <= 3; offset += 1) {
    years.add(currentYear + offset);
  }
  years.add(currentYear);
  return Array.from(years).sort((a, b) => a - b);
}

function ExportCard({
  definition,
  currentYear,
}: {
  definition: ExportCardDefinition;
  currentYear: number;
}) {
  const years = yearOptions(currentYear);
  const [tahun, setTahun] = useState(
    definition.filterMode === "year_month" ? String(currentYear) : "",
  );
  const [bulan, setBulan] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");

  const params = new URLSearchParams({ jenis: definition.id });
  if (definition.filterMode === "year_optional") {
    if (tahun) params.set("tahun", tahun);
  } else if (definition.filterMode === "date_range") {
    if (dari) params.set("dari", dari);
    if (sampai) params.set("sampai", sampai);
  } else if (definition.filterMode === "year_month") {
    params.set("tahun", tahun || String(currentYear));
    if (bulan) params.set("bulan", bulan);
  }
  const href = `/api/manajemen-data/export?${params.toString()}`;
  const dateRangeInvalid = Boolean(dari && sampai && dari > sampai);

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center text-muted-foreground">
            <FileSpreadsheet aria-hidden="true" className="size-4" />
          </span>
          <div className="space-y-1">
            <CardTitle className="text-base">{definition.label}</CardTitle>
            <CardDescription>{definition.description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="mt-auto space-y-4">
        {definition.filterMode === "year_optional" && (
          <label className="grid gap-1.5 text-sm font-medium">
            {definition.dateLabel ?? "Tahun"}
            <select
              value={tahun}
              onChange={(event) => setTahun(event.target.value)}
              className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
            >
              <option value="">Semua periode</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>
        )}

        {definition.filterMode === "date_range" && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {definition.dateLabel ?? "Rentang tanggal"} (opsional). Kosongkan
              untuk semua tanggal.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium">
                Dari tanggal
                <Input
                  type="date"
                  value={dari}
                  max={sampai || undefined}
                  onChange={(event) => setDari(event.target.value)}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Sampai tanggal
                <Input
                  type="date"
                  value={sampai}
                  min={dari || undefined}
                  onChange={(event) => setSampai(event.target.value)}
                />
              </label>
            </div>
            {dateRangeInvalid && (
              <p role="alert" className="text-xs text-destructive">
                Tanggal mulai tidak boleh setelah tanggal akhir.
              </p>
            )}
          </div>
        )}

        {definition.filterMode === "year_month" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">
              Tahun
              <select
                value={tahun}
                onChange={(event) => setTahun(event.target.value)}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Bulan
              <select
                value={bulan}
                onChange={(event) => setBulan(event.target.value)}
                className="h-11 rounded-lg border border-input bg-background px-3 text-base sm:h-9 sm:text-sm"
              >
                <option value="">Tahunan (semua bulan)</option>
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Format berkas: Excel (.xlsx)
          </p>
          {dateRangeInvalid ? (
            <Button type="button" disabled>
              <Download aria-hidden="true" />
              Unduh (.xlsx)
            </Button>
          ) : (
            <Button asChild>
              <a href={href} download>
                <Download aria-hidden="true" />
                Unduh (.xlsx)
              </a>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ExportSection({
  definitions,
  currentYear,
}: {
  definitions: ExportCardDefinition[];
  currentYear: number;
}) {
  return (
    <section id="ekspor" aria-labelledby="judul-ekspor" className="space-y-4">
      <div className="space-y-1">
        <h2 id="judul-ekspor" className="text-xl font-semibold tracking-tight">
          Ekspor data
        </h2>
        <p className="text-sm text-muted-foreground">
          Unduh data dalam format Excel (.xlsx). Isi berkas mengikuti hak akses
          peran Anda dan setiap unduhan tercatat di jejak audit.
        </p>
      </div>
      {definitions.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Anda tidak memiliki izin untuk mengekspor data.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {definitions.map((definition) => (
            <ExportCard
              key={definition.id}
              definition={definition}
              currentYear={currentYear}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function statusBadge(status: ImportPreviewRowView["status"]) {
  if (status === "valid") {
    return <Badge variant="secondary">Valid</Badge>;
  }
  if (status === "duplicate") {
    return <Badge variant="outline">Duplikat</Badge>;
  }
  return <Badge variant="destructive">Bermasalah</Badge>;
}

function outcomeBadge(outcome: ImportCommitRowView["outcome"]) {
  if (outcome === "imported") {
    return <Badge variant="secondary">Disimpan</Badge>;
  }
  if (outcome === "skipped_duplicate") {
    return <Badge variant="outline">Dilewati (duplikat)</Badge>;
  }
  return <Badge variant="outline">Dilewati (bermasalah)</Badge>;
}

function ImportCard({ definition }: { definition: ImportCardDefinition }) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewView | null>(null);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportCommitResultView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"preview" | "confirm" | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  function resetFlow() {
    setSelectedFile(null);
    setPreview(null);
    setPreviewFile(null);
    setError(null);
    setInputKey((value) => value + 1);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreview(null);
    setPreviewFile(null);
    setResult(null);
    setError(null);
  }

  async function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    if (!selectedFile) {
      setError("Pilih berkas Excel (.xlsx) terlebih dahulu.");
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith(".xlsx")) {
      setError("Format berkas harus .xlsx.");
      return;
    }
    const formData = new FormData();
    formData.append("jenis", definition.id);
    formData.append("file", selectedFile);
    setBusy("preview");
    try {
      const response = await fetch("/api/manajemen-data/import/preview", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; preview?: ImportPreviewView }
        | null;
      if (!response.ok || !payload?.ok || !payload.preview) {
        setError(
          payload?.message ?? "Berkas gagal dipratinjau. Periksa kembali berkas Anda.",
        );
        return;
      }
      setPreview(payload.preview);
      setPreviewFile(selectedFile);
    } catch {
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  async function handleConfirm(allowPartial: boolean) {
    if (!preview || !previewFile || busy) return;
    setError(null);
    const formData = new FormData();
    formData.append("jenis", definition.id);
    formData.append("file", previewFile);
    formData.append("token", preview.token);
    formData.append("allowPartial", allowPartial ? "true" : "false");
    setBusy("confirm");
    try {
      const response = await fetch("/api/manajemen-data/import/confirm", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; result?: ImportCommitResultView }
        | null;
      if (!response.ok || !payload?.ok || !payload.result) {
        setError(payload?.message ?? "Impor gagal disimpan. Tidak ada data yang diubah.");
        return;
      }
      setResult(payload.result);
      setSelectedFile(null);
      setPreview(null);
      setPreviewFile(null);
      setInputKey((value) => value + 1);
    } catch {
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(null);
    }
  }

  const templateHref = `/api/manajemen-data/template?jenis=${definition.id}`;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-base">{definition.label}</CardTitle>
            <CardDescription>{definition.description}</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={templateHref} download>
              <Download aria-hidden="true" />
              Unduh template
            </a>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <details className="rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium">
            Kolom template dan ketentuan
          </summary>
          <div className="mt-3 space-y-3">
            <p className="text-muted-foreground">
              Sheet data: <strong>{definition.sheetName}</strong>. Baris data
              dimulai pada baris ke-2. Sheet Contoh hanya ilustrasi dan tidak
              ikut diimpor.
            </p>
            <ul className="divide-y rounded-lg border bg-background">
              {definition.instructions.map((instruction) => (
                <li key={instruction.kolom} className="grid gap-2 px-3 py-3 text-xs md:grid-cols-[minmax(8rem,1fr)_auto_minmax(12rem,2fr)_minmax(8rem,1.5fr)]">
                  <div>
                    <span className="text-muted-foreground md:hidden">Kolom · </span>
                    <span className="font-medium">{instruction.kolom}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground md:hidden">Wajib · </span>
                    {instruction.wajib}
                  </div>
                  <div className="break-words">
                    <span className="text-muted-foreground md:hidden">Keterangan · </span>
                    {instruction.keterangan}
                  </div>
                  <div className="break-words text-muted-foreground">
                    <span className="md:hidden">Contoh · </span>
                    {instruction.contoh}
                  </div>
                </li>
              ))}
            </ul>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              {definition.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
              <li>
                Berkas harus berformat .xlsx, maksimal 2 MB, dan maksimal 1.000
                baris data. Formula Excel dan makro ditolak.
              </li>
            </ul>
          </div>
        </details>

        <form onSubmit={handlePreview} className="space-y-3">
          <div className="grid gap-2">
            <label
              htmlFor={`file-${definition.id}`}
              className="text-sm font-medium"
            >
              Pilih berkas Excel (.xlsx)
            </label>
            <Input
              key={inputKey}
              id={`file-${definition.id}`}
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFileChange}
              disabled={busy !== null}
              aria-describedby={`hint-${definition.id}`}
            />
            <p id={`hint-${definition.id}`} className="text-xs text-muted-foreground">
              Gunakan template resmi KasRT. Berkas hanya diproses di server dan
              tidak disimpan permanen.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy !== null || !selectedFile}>
              {busy === "preview" ? (
                <Loader2 aria-hidden="true" className="animate-spin" />
              ) : (
                <Upload aria-hidden="true" />
              )}
              {busy === "preview" ? "Memeriksa berkas..." : "Unggah & Pratinjau"}
            </Button>
            {preview && (
              <Button
                type="button"
                variant="outline"
                onClick={resetFlow}
                disabled={busy !== null}
              >
                Batalkan impor
              </Button>
            )}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {preview && (
          <div className="space-y-4 rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="font-semibold">Pratinjau impor</h4>
                <p className="text-xs text-muted-foreground">
                  Berkas: {preview.fileName}
                </p>
              </div>
              <Badge variant="outline">Belum disimpan</Badge>
            </div>

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Total baris</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {preview.summary.totalRows}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Baris valid</dt>
                <dd className="text-lg font-semibold tabular-nums text-primary">
                  {preview.summary.validRows}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Bermasalah</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {preview.summary.invalidRows}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Duplikat</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {preview.summary.duplicateRows}
                </dd>
              </div>
            </dl>

            {preview.summary.duplicateRows > 0 && (
              <p className="flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Baris duplikat (baik di dalam berkas maupun yang sudah ada di
                database) tidak akan disimpan dan tidak mengubah data lama.
              </p>
            )}

            <div className="overflow-hidden rounded-lg border">
              <div className="hidden grid-cols-[4rem_7rem_minmax(0,1fr)_minmax(0,2fr)] gap-3 bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground md:grid">
                <span>Baris</span><span>Status</span><span>Data</span><span>Keterangan</span>
              </div>
              <ul className="divide-y">
                {preview.rows.map((row) => (
                  <li key={row.rowNumber} className="grid gap-1 px-3 py-3 text-sm md:grid-cols-[4rem_7rem_minmax(0,1fr)_minmax(0,2fr)] md:items-center md:gap-3 md:py-2">
                    <span className="text-xs tabular-nums text-muted-foreground md:text-sm">Baris {row.rowNumber}</span>
                    <span>{statusBadge(row.status)}</span>
                    <span className="break-words font-medium">{row.label}</span>
                    <span className="break-words text-xs text-muted-foreground">
                      {row.messages.length > 0 ? row.messages.join(" ") : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {!preview.canImport ? (
              <div
                role="alert"
                className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm"
              >
                <p className="flex items-start gap-2 text-destructive">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Tidak ada baris valid yang dapat disimpan. Perbaiki berkas
                    lalu unggah ulang; tidak ada data yang diubah.
                  </span>
                </p>
                <Button type="button" variant="outline" onClick={resetFlow}>
                  Batalkan impor
                </Button>
              </div>
            ) : preview.summary.invalidRows > 0 ? (
              <div
                role="alert"
                className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
              >
                <p className="flex items-start gap-2">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Terdapat {preview.summary.invalidRows} baris bermasalah.
                    Belum ada data yang disimpan. Pilih untuk membatalkan seluruh
                    impor atau melanjutkan hanya {preview.summary.validRows} baris
                    valid (baris bermasalah dan duplikat akan dilewati).
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetFlow}
                    disabled={busy !== null}
                  >
                    Batalkan semua impor
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleConfirm(true)}
                    disabled={busy !== null}
                  >
                    {busy === "confirm" ? (
                      <Loader2 aria-hidden="true" className="animate-spin" />
                    ) : (
                      <CheckCircle2 aria-hidden="true" />
                    )}
                    {busy === "confirm"
                      ? "Menyimpan..."
                      : `Impor baris valid saja (${preview.summary.validRows})`}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">
                <p className="flex items-start gap-2">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>
                    Tidak ada baris bermasalah. Belum ada data yang disimpan
                    sampai Anda menekan tombol konfirmasi.
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetFlow}
                    disabled={busy !== null}
                  >
                    Batalkan impor
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleConfirm(false)}
                    disabled={busy !== null}
                  >
                    {busy === "confirm" ? (
                      <Loader2 aria-hidden="true" className="animate-spin" />
                    ) : (
                      <CheckCircle2 aria-hidden="true" />
                    )}
                    {busy === "confirm"
                      ? "Menyimpan..."
                      : "Konfirmasi dan simpan"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {result && (
          <div
            role="status"
            className="space-y-4 rounded-lg border border-primary/30 bg-primary/5 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="font-semibold">Laporan hasil impor</h4>
                <p className="text-xs text-muted-foreground">
                  {result.label} — {result.fileName}
                </p>
              </div>
              <Badge>Selesai</Badge>
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Total baris</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {result.summary.totalRows}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Berhasil disimpan</dt>
                <dd className="text-lg font-semibold tabular-nums text-primary">
                  {result.summary.importedRows}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Dilewati (duplikat)</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {result.summary.skippedDuplicateRows}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Dilewati (bermasalah)</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {result.summary.skippedInvalidRows}
                </dd>
              </div>
            </dl>
            <div className="overflow-hidden rounded-lg border bg-background">
              <div className="hidden grid-cols-[4rem_9rem_minmax(0,1fr)_minmax(0,2fr)] gap-3 bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground md:grid">
                <span>Baris</span><span>Hasil</span><span>Data</span><span>Keterangan</span>
              </div>
              <ul className="divide-y">
                {result.rows.map((row) => (
                  <li key={row.rowNumber} className="grid gap-1 px-3 py-3 text-sm md:grid-cols-[4rem_9rem_minmax(0,1fr)_minmax(0,2fr)] md:items-center md:gap-3 md:py-2">
                    <span className="text-xs tabular-nums text-muted-foreground md:text-sm">Baris {row.rowNumber}</span>
                    <span>{outcomeBadge(row.outcome)}</span>
                    <span className="break-words font-medium">{row.label}</span>
                    <span className="break-words text-xs text-muted-foreground">{row.message}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setResult(null);
                resetFlow();
              }}
            >
              Impor berkas lain
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ImportSection({
  definitions,
}: {
  definitions: ImportCardDefinition[];
}) {
  return (
    <section id="impor" aria-labelledby="judul-impor" className="space-y-4">
      <div className="space-y-1">
        <h2 id="judul-impor" className="text-xl font-semibold tracking-tight">
          Impor data
        </h2>
        <p className="text-sm text-muted-foreground">
          Impor hanya tersedia untuk data rumah tangga dan iuran bulanan baru
          yang belum berjalan. Pembayaran, pengajuan, penyelesaian, transaksi
          Buku Kas, dan saldo tidak dapat diimpor melalui Excel.
        </p>
      </div>
      {definitions.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Anda tidak memiliki izin untuk mengimpor data. Hubungi Super Admin,
          Ketua RT, atau Bendahara sesuai wewenang.
        </p>
      ) : (
        <div className="space-y-4">
          {definitions.map((definition) => (
            <ImportCard key={definition.id} definition={definition} />
          ))}
        </div>
      )}
    </section>
  );
}

function TemplateSection({
  definitions,
}: {
  definitions: ImportCardDefinition[];
}) {
  return (
    <section id="template" aria-labelledby="judul-template" className="space-y-4">
      <div className="space-y-1">
        <h2 id="judul-template" className="text-xl font-semibold tracking-tight">
          Unduh template
        </h2>
        <p className="text-sm text-muted-foreground">
          Gunakan template resmi agar nama sheet dan kolom sesuai dengan
          pemeriksaan server. Template berisi sheet data kosong, petunjuk
          pengisian, dan contoh terpisah.
        </p>
      </div>
      {definitions.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Template impor hanya tersedia untuk peran yang berwenang mengimpor
          data.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {definitions.map((definition) => (
            <Card key={definition.id}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{definition.label}</CardTitle>
                <CardDescription>
                  Sheet data “{definition.sheetName}” dengan kolom:{" "}
                  {definition.headers.join(", ")}.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  {definition.templateFileName}
                </p>
                <Button asChild variant="outline">
                  <a
                    href={`/api/manajemen-data/template?jenis=${definition.id}`}
                    download
                  >
                    <Download aria-hidden="true" />
                    Unduh template (.xlsx)
                  </a>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

export function DataManagementClient({
  exportDefinitions,
  importDefinitions,
  currentYear,
}: {
  exportDefinitions: ExportCardDefinition[];
  importDefinitions: ImportCardDefinition[];
  currentYear: number;
}) {
  return (
    <div className="space-y-10">
      <div className="flex items-start gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="text-muted-foreground">
          Tidak ada data yang disimpan sebelum Anda mengonfirmasi pratinjau
          impor. Semua pemeriksaan berkas dan baris dilakukan di server, dan
          tindakan ekspor maupun impor yang berhasil dicatat di jejak audit.
        </p>
      </div>
      <ExportSection
        definitions={exportDefinitions}
        currentYear={currentYear}
      />
      <ImportSection definitions={importDefinitions} />
      <TemplateSection definitions={importDefinitions} />
    </div>
  );
}
