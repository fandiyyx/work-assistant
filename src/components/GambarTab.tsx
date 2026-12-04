"use client";

import { useEffect, useRef, useState } from "react";
import { kb, saveBlob } from "@/lib/client";

type Out = { key: string; src: string; name: string; info: string; blob: Blob; out: string };
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();

function palette(cv: HTMLCanvasElement) {
  const s = Math.min(1, 120 / Math.max(cv.width, cv.height));
  const w = Math.max(1, Math.round(cv.width * s));
  const h = Math.max(1, Math.round(cv.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.drawImage(cv, 0, 0, w, h);
  const px = x.getImageData(0, 0, w, h).data;
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const k = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    const b = bins.get(k) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++;
    b.r += px[i];
    b.g += px[i + 1];
    b.b += px[i + 2];
    bins.set(k, b);
  }
  const cols = [...bins.values()].sort((a, b) => b.n - a.n).map((b) => [b.r / b.n, b.g / b.n, b.b / b.n]);
  const pick: number[][] = [];
  for (const c2 of cols) {
    if (pick.every((p) => Math.hypot(p[0] - c2[0], p[1] - c2[1], p[2] - c2[2]) > 48)) pick.push(c2);
    if (pick.length === 6) break;
  }
  return pick.map(hex);
}

export default function GambarTab() {
  const [files, setFiles] = useState<File[]>([]);
  const [max, setMax] = useState(1080);
  const [fmt, setFmt] = useState("image/jpeg");
  const [q, setQ] = useState(80);
  const [outs, setOuts] = useState<Out[]>([]);
  const [pal, setPal] = useState<{ from: string; colors: string[] } | null>(null);
  const [msg, setMsg] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!files.length) return;
    let cancelled = false;
    const urls: string[] = [];
    (async () => {
      setMsg(`Memproses ${files.length} foto …`);
      const res: Out[] = [];
      for (const [i, f] of files.entries()) {
        try {
          const bm = await createImageBitmap(f);
          if (cancelled) return;
          const s = Math.min(1, max / bm.width);
          const w = Math.round(bm.width * s);
          const h = Math.round(bm.height * s);
          const cv = document.createElement("canvas");
          cv.width = w;
          cv.height = h;
          const cx = cv.getContext("2d")!;
          if (fmt === "image/jpeg") {
            cx.fillStyle = "#fff";
            cx.fillRect(0, 0, w, h);
          }
          cx.imageSmoothingQuality = "high";
          cx.drawImage(bm, 0, 0, w, h);
          const blob = await new Promise<Blob>((r) => cv.toBlob((b) => r(b!), fmt, q / 100));
          if (cancelled) return;
          if (i === 0) setPal({ from: f.name, colors: palette(cv) });
          const src = URL.createObjectURL(blob);
          urls.push(src);
          const pct = Math.round((1 - blob.size / f.size) * 100);
          res.push({
            key: f.name + i,
            src,
            name: f.name,
            blob,
            out: f.name.replace(/\.[^.]+$/, "") + `-${w}px.${EXT[fmt]}`,
            info: `${bm.width}×${bm.height} · ${kb(f.size)} → ${w}×${h} · ${kb(blob.size)}` + (pct > 0 ? ` (hemat ${pct}%)` : ""),
          });
          bm.close();
        } catch {
          res.push({ key: f.name + i, src: "", name: f.name, blob: new Blob(), out: "", info: "Tidak bisa dibaca" });
        }
      }
      if (cancelled) {
        urls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setOuts((prev) => {
        prev.forEach((o) => o.src && URL.revokeObjectURL(o.src));
        return res;
      });
      setMsg("");
    })();
    return () => {
      cancelled = true;
    };
  }, [files, max, fmt, q]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2">
        <h2 className="h2">Alat Gambar</h2>
        <p className="text-mute">Perkecil dan kompres foto untuk media sosial atau WhatsApp, ubah format, dan ambil palet warnanya. Semua diproses di browser.</p>
      </div>

      <div className="card p-4">
        <label
          className={`drop flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-brown bg-card px-6 py-4 ${drag ? "bg-sea" : ""}`}
          tabIndex={0}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileRef.current?.click())}
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            setFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith("image/")));
          }}
        >
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden className="flex-none">
            <rect x="4" y="7" width="32" height="26" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="14" cy="16" r="3" fill="#d6127e" />
            <path d="M6 31l10-10 7 7 4-4 9 9" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <div className="text-center">
            <b className="block">Pilih atau seret foto</b>
            <small className="text-mute">JPG, PNG atau WebP · bisa beberapa sekaligus</small>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              setFiles([...(e.target.files || [])]);
              e.target.value = "";
            }}
          />
        </label>
        <div className="mt-4 flex flex-wrap items-end gap-2.5 w-full">
          <label className="field flex-[1_1_120px]">
            Lebar maksimal (px)
            <input className="input" type="number" min={16} value={max} onChange={(e) => setMax(Number(e.target.value) || 1080)} />
          </label>
          <label className="field flex-[1_1_120px]">
            Format
            <select className="input" value={fmt} onChange={(e) => setFmt(e.target.value)}>
              <option value="image/jpeg">JPG</option>
              <option value="image/webp">WebP</option>
              <option value="image/png">PNG</option>
            </select>
          </label>
          <label className="field flex-[1_1_120px]">
            Kualitas {q}%
            <input type="range" min={40} max={100} value={q} onChange={(e) => setQ(Number(e.target.value))} className="min-h-11 accent-brown" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[
            ["Instagram 1080", 1080],
            ["WhatsApp 1600", 1600],
            ["Full HD 1920", 1920],
            ["Web 800", 800],
          ].map(([l, w]) => (
            <button key={l} className="chip" aria-pressed={max === w} onClick={() => setMax(w as number)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="msg rounded-xl p-3">{msg}</div>}

      <div className="grid gap-3">
        {outs.map((o) => (
          <div key={o.key} className="card grid grid-cols-[96px_1fr_auto] items-center gap-3 max-sm:grid-cols-[72px_1fr]">
            {o.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.src} alt="" className="h-18 w-24 rounded-lg object-cover max-sm:h-14 max-sm:w-18" />
            ) : (
              <span />
            )}
            <div>
              <b>{o.name}</b>
              <small className="block text-mute">{o.info}</small>
            </div>
            {o.out && (
              <button className="btn max-sm:col-span-2" onClick={() => saveBlob(o.out, o.blob)}>
                Unduh
              </button>
            )}
          </div>
        ))}
      </div>

      {pal && (
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-3">
            <b>Palet warna</b>
            <span className="note text-sm">dari {pal.from}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {pal.colors.map((c) => (
              <button
                key={c}
                className="flex min-h-19 w-23 items-end justify-center rounded-[10px] border border-line p-1 text-xs font-bold"
                style={{ background: c }}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(c);
                    setMsg("Disalin: " + c);
                  } catch {
                    setMsg("Kode warna: " + c);
                  }
                }}
              >
                <span className="rounded-md bg-white/90 px-1.5 text-[#13242e]">{c}</span>
              </button>
            ))}
          </div>
          <p className="note mt-3 text-sm">Klik warna untuk menyalin kode HEX-nya.</p>
        </div>
      )}
    </section>
  );
}
