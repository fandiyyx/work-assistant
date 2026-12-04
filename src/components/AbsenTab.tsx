"use client";

import { useMemo, useRef, useState } from "react";
import { api, saveBlob, send } from "@/lib/client";
import {
  HARI,
  buildRecap,
  dObj,
  fmtD,
  itemsToLines,
  nextOverride,
  num,
  parseLines,
  type Rec,
  type TextItem,
} from "@/lib/absen";
import type { Recap, State } from "./types";

type Props = {
  state: State;
  reload: (recapId?: number) => Promise<void>;
  saveSetting: (key: string, value: string) => void;
  onError: (m: string) => void;
};

async function readPdf(buf: ArrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: TextItem[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    pages.push(
      tc.items.map((it) => {
        const t = it as { str?: string; transform?: number[] };
        return { str: t.str ?? "", x: t.transform?.[4] ?? 0, y: t.transform?.[5] ?? 0 };
      }),
    );
  }
  return itemsToLines(pages);
}

async function readSheet(buf: ArrayBuffer) {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const lines: string[] = [];
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: false, dateNF: "dd/mm/yyyy", defval: "" });
    for (const r of rows) lines.push(r.map((c) => String(c).trim()).filter(Boolean).join(" "));
  }
  return lines;
}

export default function AbsenTab({ state, reload, saveSetting, onError }: Props) {
  const recap = state.recap;
  const rules = {
    jam: state.settings.jam ?? "",
    siang: state.settings.siang ?? "12:00",
    pulang: state.settings.pulang ?? "14:00",
  };
  const [overrides, setOverrides] = useState<Record<string, number>>(recap?.overrides ?? {});
  const [msg, setMsg] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Reset manual values when another recap is shown (adjusting state during render).
  const [shownRecap, setShownRecap] = useState(recap);
  if (shownRecap !== recap) {
    setShownRecap(recap);
    setOverrides(recap?.overrides ?? {});
  }

  const recs: Rec[] = useMemo(() => (recap?.records ?? []).map(([name, date, times]) => ({ name, date, times })), [recap]);
  const { list, cols } = useMemo(
    () => buildRecap(recs, rules, overrides),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recs, rules.jam, rules.siang, rules.pulang, overrides],
  );
  const totHk = list.reduce((s, p) => s + p.hk, 0);
  const halves = list.reduce((s, p) => s + cols.filter((c) => p.vals[c]?.v === 0.5).length, 0);
  const dayTotal = (c: string) => list.reduce((s, p) => s + (p.vals[c]?.v ?? 0), 0);

  async function load(f?: File | null) {
    if (!f) return;
    setMsg("Membaca " + f.name + " …");
    try {
      const buf = await f.arrayBuffer();
      const lines = /\.pdf$/i.test(f.name) ? await readPdf(buf) : await readSheet(buf);
      const { recs: r, skipped } = parseLines(lines);
      if (!r.length) {
        setMsg(`Tidak ada baris absen yang terbaca di ${f.name}. Format yang dikenali: Nama, tanggal (dd/mm/yyyy), jam.`);
        return;
      }
      setMsg("Menyimpan …");
      const saved = await api<Recap>(
        "/api/recaps",
        send("POST", { source: `${f.name} · ${r.length} baris${skipped ? `, ${skipped} baris lain dilewati` : ""}`, records: r.map((x) => [x.name, x.date, x.times]) }),
      );
      await reload(saved.id);
      setMsg("");
    } catch (e) {
      setMsg("File tidak bisa dibaca: " + ((e as Error).message || e));
    }
  }

  async function cycle(personKey: string, date: string) {
    const k = `${personKey}|${date}`;
    const nv = nextOverride(overrides[k]);
    setOverrides((o) => {
      const n = { ...o };
      if (nv === null) delete n[k];
      else n[k] = nv;
      return n;
    });
    try {
      await api("/api/overrides", send("PUT", { person_key: personKey, date, value: nv }));
    } catch (e) {
      onError((e as Error).message);
    }
  }

  function cellText(p: (typeof list)[number], c: string) {
    const t = p.days[c];
    const v = p.vals[c];
    if (!t || !v || v.v === 0) return "-";
    return t[0] + (v.v === 0.5 ? "½" : "");
  }

  async function downloadPdf() {
    const { jsPDF } = await import("jspdf");
    const { autoTable } = await import("jspdf-autotable");
    const head = ["No", "Nama", ...cols.map((c) => `${HARI[dObj(c).getDay()]}\n${dObj(c).getDate()}/${dObj(c).getMonth() + 1}`), "Total\nhari"];
    const body = list.map((p, i) => [i + 1, p.name, ...cols.map((c) => cellText(p, c)), num(p.hk)]);
    const foot = ["", "Total", ...cols.map((c) => num(dayTotal(c))), num(totHk)];
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const M = 6, W = 210 - 2 * M, FS = 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Rekap Absensi Mingguan", M, M + 7);
    doc.setFontSize(11);
    doc.text(`Periode: ${fmtD(cols[0])} - ${fmtD(cols[cols.length - 1])}     ½ = setengah hari`, M, M + 13);
    const nCol = cols.length + 1, noW = 9, nmW = 32, cW = (W - noW - nmW) / nCol;
    const columnStyles: Record<number, { cellWidth?: number; halign?: "left" }> = { 0: { cellWidth: noW }, 1: { halign: "left", cellWidth: nmW } };
    for (let i = 0; i < nCol; i++) columnStyles[i + 2] = { cellWidth: cW };
    autoTable(doc, {
      head: [head],
      body,
      foot: [foot],
      startY: M + 16,
      theme: "grid",
      margin: { top: M, bottom: M, left: M, right: M },
      showFoot: "lastPage",
      tableWidth: W,
      styles: { font: "helvetica", fontStyle: "bold", fontSize: FS, cellPadding: { top: 1, bottom: 1, left: 0.5, right: 0.5 }, halign: "center", valign: "middle", lineColor: [170, 160, 140], lineWidth: 0.15, textColor: [19, 36, 46] },
      headStyles: { fillColor: [19, 36, 46], textColor: 255 },
      footStyles: { fillColor: [240, 234, 220], textColor: [19, 36, 46] },
      columnStyles,
      didParseCell: (d) => {
        const ci = d.column.index;
        if (ci === cols.length + 2 && d.section === "body") d.cell.styles.fillColor = [240, 234, 220];
        if (d.section !== "body") return;
        const i = ci - 2;
        if (i >= 0 && i < cols.length) {
          const t = String(d.cell.raw);
          if (t.includes("½")) {
            d.cell.styles.fillColor = [255, 236, 170];
            d.cell.styles.fontSize = 12;
          } else if (rules.jam && t !== "-" && t.slice(0, 5) > rules.jam && dObj(cols[i]).getDay() !== 0) d.cell.styles.fillColor = [253, 220, 235];
        }
      },
    });
    saveBlob(`Rekap-absen-${cols[0]}_${cols[cols.length - 1]}.pdf`, doc.output("blob"));
  }

  async function copyExcel() {
    const per = `${fmtD(cols[0])} - ${fmtD(cols[cols.length - 1])}`;
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const B = "border:.5pt solid #A89F8C;";
    const T = "mso-number-format:'\\@';";
    const dayHead = cols.map((c) => `${HARI[dObj(c).getDay()]} ${dObj(c).getDate()}/${dObj(c).getMonth() + 1}`);
    const th = (t: string) => `<th style="${B}background:#13242E;color:#FFFFFF;font-weight:700;text-align:center">${esc(t)}</th>`;
    const rows = list
      .map(
        (p, i) =>
          `<tr><td style="${B}text-align:center" x:num="${i + 1}">${i + 1}</td><td style="${B}">${esc(p.name)}</td>` +
          cols
            .map((c) => {
              const t = cellText(p, c);
              const half = t.includes("½");
              return `<td style="${B}text-align:center;${T}${half ? "background:#FFECAA;font-weight:700" : ""}">${esc(half ? t.replace("½", " (½)") : t)}</td>`;
            })
            .join("") +
          `<td style="${B}text-align:center;font-weight:700;background:#F0EADC" x:num="${p.hk}">${num(p.hk)}</td></tr>`,
      )
      .join("");
    const foot =
      `<tr><td style="${B}"></td><td style="${B}font-weight:700">Total</td>` +
      cols.map((c) => `<td style="${B}text-align:center;font-weight:700" x:num="${dayTotal(c)}">${num(dayTotal(c))}</td>`).join("") +
      `<td style="${B}text-align:center;font-weight:700;background:#F0EADC" x:num="${totHk}">${num(totHk)}</td></tr>`;
    const n = cols.length + 3;
    const html =
      `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt">` +
      `<tr><td colspan="${n}" style="font-size:14pt;font-weight:700">Rekap Absensi Mingguan</td></tr>` +
      `<tr><td colspan="${n}">Periode: ${esc(per)} · (½) = setengah hari</td></tr><tr><td colspan="${n}"></td></tr>` +
      `<tr>${["No", "Nama", ...dayHead, "Total hari"].map(th).join("")}</tr>${rows}${foot}</table></body></html>`;
    const tsv = [
      ["Rekap Absensi Mingguan"],
      ["Periode: " + per],
      [],
      ["No", "Nama", ...dayHead, "Total hari"],
      ...list.map((p, i) => [i + 1, p.name, ...cols.map((c) => cellText(p, c).replace("½", " (½)")), num(p.hk)]),
    ]
      .map((r) => r.join("\t"))
      .join("\n");
    try {
      if (window.ClipboardItem && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([tsv], { type: "text/plain" }) }),
        ]);
      } else await navigator.clipboard.writeText(tsv);
      setMsg("Tabel tersalin lengkap dengan judul, garis dan warna. Klik sel A1 di Excel lalu tempel (Ctrl+V).");
    } catch {
      setMsg("Browser menolak menyalin. Blok tabel lalu salin manual.");
    }
  }

  const per = cols.length ? `${fmtD(cols[0])} – ${fmtD(cols[cols.length - 1])}` : "–";

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2">
        <h2 className="h2">Rekap Absen Mingguan</h2>
        <p className="text-mute">Masukkan file dari Attendance Management, rekap langsung jadi, tersimpan, dan siap cetak.</p>
      </div>

      <div className="card grid grid-cols-[repeat(auto-fit,minmax(max(200px,1fr),1fr))] gap-4">
        <div
          className={`drop flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-brown px-6 py-4 ${drag ? "bg-sea" : "bg-card"}`}
          role="button"
          tabIndex={0}
          aria-label="Pilih atau seret file absen"
          onClick={(e) => e.target !== fileRef.current && fileRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileRef.current?.click())}
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            load(e.dataTransfer.files[0]);
          }}
        >
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden className="flex-none">
            <rect x="7" y="3" width="26" height="34" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M13 13h14M13 19h14M13 25h9" stroke="currentColor" strokeWidth="2" />
            <circle cx="29" cy="30" r="7" fill="#2563eb" />
            <path d="M29 26v8M25 30h8" stroke="#fff" strokeWidth="2" />
          </svg>
          <div className="text-center">
            <b className="block">Pilih atau seret file absen</b>
            <small className="text-mute">PDF, Excel (.xls/.xlsx) atau CSV dari Attendance Management</small>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.xls,.xlsx,.csv,.txt"
            hidden
            onChange={(e) => {
              load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <div className="flex flex-col justify-center gap-2">
          <button className="btn w-full" disabled={!list.length} onClick={downloadPdf}>
            Unduh PDF untuk dicetak
          </button>
          <button className="btn btn-alt w-full" disabled={!list.length} onClick={copyExcel}>
            Salin ke Excel
          </button>
        </div>
      </div>

      <div className="card p-4 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3 text-[14px]">
        <label className="flex items-center gap-2">
          Riwayat
          <select
            className="input"
            value={recap?.id ?? ""}
            onChange={(e) => e.target.value && reload(Number(e.target.value))}
            disabled={!state.recaps.length}
          >
            {!state.recaps.length && <option value="">Belum ada</option>}
            {state.recaps.map((r) => (
              <option key={r.id} value={r.id}>
                {fmtD(r.period_start)} – {fmtD(r.period_end)}
              </option>
            ))}
          </select>
        </label>
        <TimeSetting label="Batas jam masuk" value={rules.jam} onChange={(v) => saveSetting("jam", v)} />
        <TimeSetting label="Setengah hari jika masuk mulai" value={rules.siang} onChange={(v) => saveSetting("siang", v)} />
        <TimeSetting label="atau pulang sebelum" value={rules.pulang} onChange={(v) => saveSetting("pulang", v)} />
      </div>

      {msg && (
        <div className="msg rounded-xl p-3" role="status">
          {msg}
        </div>
      )}

      {!recap ? (
        <div className="card min-h-50 flex flex-col items-center justify-center gap-2 text-mute">
          Belum ada rekap. Masukkan file absen minggu ini untuk mulai.
        </div>
      ) : (
        <>
          <div className="card rounded-b-[10px] border-t-[3px] border-brown p-4 flex flex-wrap gap-x-10 gap-y-3">
            {[
              ["Periode", per],
              ["Karyawan", list.length + " orang"],
              ["Total hari kerja", num(totHk) + " hari"],
              ["Setengah hari", halves + " kali"],
            ].map(([a, b]) => (
              <div key={a} className="text-sm text-mute">
                {a}
                <b className="block text-[22px] whitespace-nowrap text-ink max-sm:text-lg">{b}</b>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-[10px] border border-line bg-card">
            <table className="w-full border-collapse text-sm max-sm:text-[13px]">
              <thead>
                <tr>
                  <Th>No</Th>
                  <Th className="sticky left-0 text-left">Nama</Th>
                  {cols.map((c) => (
                    <Th key={c}>
                      {HARI[dObj(c).getDay()]}
                      <small className="block text-xs font-normal text-mute">
                        {dObj(c).getDate()}/{dObj(c).getMonth() + 1}
                      </small>
                    </Th>
                  ))}
                  <Th>Hari</Th>
                </tr>
              </thead>
              <tbody>
                {list.map((p, i) => (
                  <tr key={p.key}>
                    <td className="w-10 border-b border-line px-2 py-1.5 text-center text-mute">{i + 1}</td>
                    <td className="sticky left-0 border-b border-line bg-card px-2 py-1.5 whitespace-nowrap">{p.name}</td>
                    {cols.map((c) => {
                      const t = p.days[c];
                      const v = p.vals[c];
                      if (!t || !v) return <td key={c} className="border-b border-line px-2 py-1.5 text-center text-line">–</td>;
                      const late = rules.jam && t[0] > rules.jam && v.v !== 0.5 && dObj(c).getDay() !== 0;
                      const cls = [
                        "cursor-pointer border-b border-line px-2 py-1.5 text-center whitespace-nowrap",
                        v.v === 0.5 ? "bg-amb font-semibold" : late ? "bg-late font-semibold text-mag" : "",
                        v.v === 0 ? "text-mute line-through" : "",
                        v.man ? "shadow-[inset_0_0_0_2px_var(--brown)]" : "",
                      ].join(" ");
                      return (
                        <td
                          key={c}
                          className={cls}
                          tabIndex={0}
                          title={t.join(", ") + (v.why ? " · " + v.why : "") + (v.man ? " · diubah manual" : "")}
                          onClick={() => cycle(p.key, c)}
                          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), cycle(p.key, c))}
                        >
                          {t[0]}
                          {v.v === 0.5 && <span className="ml-1 inline-block rounded-full bg-brown px-1.5 text-[11px] leading-4 font-extrabold text-white">½</span>}
                        </td>
                      );
                    })}
                    <td className="border-b border-line px-2 py-1.5 text-center text-base font-extrabold">{num(p.hk)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-extrabold">
                  <td className="border-t-2 border-brown" />
                  <td className="sticky left-0 border-t-2 border-brown bg-card px-2 py-1.5">Total</td>
                  {cols.map((c) => (
                    <td key={c} className="border-t-2 border-brown px-2 py-1.5 text-center">
                      {num(dayTotal(c))}
                    </td>
                  ))}
                  <td className="border-t-2 border-brown px-2 py-1.5 text-center text-base">{num(totHk)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-mute">
            <span><i className="mr-1.5 inline-block size-3.5 rounded-[3px] border border-mute/40 bg-amb align-[-2px]" />½ setengah hari</span>
            <span><i className="mr-1.5 inline-block size-3.5 rounded-[3px] border border-mute/40 bg-late align-[-2px]" />Lewat batas jam masuk</span>
            <span><i className="mr-1.5 inline-block size-3.5 rounded-[3px] align-[-2px] shadow-[inset_0_0_0_2px_var(--brown)]" />Diubah manual</span>
            <span>Klik sel: otomatis → 1 hari → ½ hari → tidak dihitung</span>
          </div>
          <div className="card p-3">
            <p className="note mb-2">
              Sumber: {recap.source}.{" "}
              <button
                className="underline"
                onClick={async () => {
                  if (!window.confirm("Hapus rekap periode ini dari riwayat?")) return;
                  await api(`/api/recaps/${recap.id}`, send("DELETE"));
                  await reload();
                }}
              >
                Hapus rekap ini
              </button>
            </p>
            <p className="note">
              Total hari = jumlah tanggal yang punya scan, termasuk hari Minggu. Setengah hari otomatis jika scan pertama mulai jam yang diatur, atau ada
              scan pulang sebelum jam yang diatur. Batas jam masuk tidak berlaku hari Minggu. Nama yang sama (beda huruf besar/kecil) digabung.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <th className={`sticky top-0 border-b-2 border-brown bg-card px-2 py-1.5 font-extrabold whitespace-nowrap ${className}`}>{children}</th>;
}

function TimeSetting({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2">
      {label}
      <input
        key={value}
        type="time"
        className="input min-h-10"
        defaultValue={value}
        onBlur={(e) => e.target.value !== value && onChange(e.target.value)}
      />
    </label>
  );
}

