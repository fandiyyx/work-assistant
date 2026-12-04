"use client";

import { useState } from "react";
import { kb } from "@/lib/client";

const PRESETS: [string, number, number, Unit, number, number][] = [
  ["Spanduk 1×3 m", 300, 100, "cm", 72, 0],
  ["X-banner 60×160", 60, 160, "cm", 150, 0],
  ["Roll banner 80×200", 80, 200, "cm", 150, 0],
  ["Poster A3", 29.7, 42, "cm", 150, 3],
  ["Brosur A4", 21, 29.7, "cm", 300, 3],
  ["Kartu nama", 9, 5.5, "cm", 300, 2],
  ["Stiker 10×10", 10, 10, "cm", 300, 2],
];
type Unit = "cm" | "mm" | "m" | "in";
const TO_IN: Record<Unit, number> = { cm: 1 / 2.54, mm: 1 / 25.4, m: 100 / 2.54, in: 1 };
const dec = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

export default function CetakTab() {
  const [w, setW] = useState(300);
  const [h, setH] = useState(100);
  const [u, setU] = useState<Unit>("cm");
  const [dpi, setDpi] = useState(72);
  const [bleed, setBleed] = useState(0);
  const [pw, setPw] = useState(3000);
  const [ph, setPh] = useState(1000);

  const b = bleed / 25.4;
  const wi = w * TO_IN[u] + 2 * b;
  const hi = h * TO_IN[u] + 2 * b;
  const outW = Math.round(wi * dpi);
  const outH = Math.round(hi * dpi);

  const pwi = w * TO_IN[u];
  const phi = h * TO_IN[u];
  const eff = pwi && phi && pw && ph ? Math.min(pw / pwi, ph / phi) : 0;
  const verdict =
    eff >= 250
      ? ["bg-okbg", "Tajam: aman untuk stiker, brosur dan kartu nama."]
      : eff >= 140
        ? ["bg-okbg", "Bagus untuk poster dan X-banner."]
        : eff >= 70
          ? ["bg-amb", "Cukup untuk spanduk/banner yang dilihat dari jauh. Kurang untuk cetak dekat."]
          : ["bg-late text-mag", "Terlalu kecil: hasil cetak akan pecah. Pakai gambar yang lebih besar."];
  const ratioDiff = pwi && phi && ph ? Math.abs(pw / ph - pwi / phi) / (pwi / phi) > 0.03 : false;

  const nIn = (v: number, set: (n: number) => void, label: string, step: string | number = "any") => (
    <label className="field flex-[1_1_120px]">
      {label}
      <input className="input" type="number" min={0} step={step} value={v} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2">
        <h2 className="h2">Ukuran Cetak</h2>
        <p className="text-mute">Ubah ukuran cetak ke piksel untuk membuat file desain, atau cek apakah gambar cukup tajam untuk dicetak.</p>
      </div>

      <div className="card p-4">
        <b className="block mb-3">Preset ukuran umum</b>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p[0]}
              className="chip"
              onClick={() => {
                setW(p[1]);
                setH(p[2]);
                setU(p[3]);
                setDpi(p[4]);
                setBleed(p[5]);
              }}
            >
              {p[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))]">
        <div className="card p-4">
          <b className="block mb-3">Ukuran cetak → ukuran file desain</b>
          <div className="mb-3 flex flex-wrap items-end gap-2.5">
            {nIn(w, setW, "Lebar")}
            {nIn(h, setH, "Tinggi")}
            <label className="field flex-[1_1_120px]">
              Satuan
              <select className="input" value={u} onChange={(e) => setU(e.target.value as Unit)}>
                <option value="cm">cm</option>
                <option value="mm">mm</option>
                <option value="m">m</option>
                <option value="in">inch</option>
              </select>
            </label>
          </div>
          <div className="mb-4 flex flex-wrap items-end gap-2.5">
            {nIn(dpi, setDpi, "Resolusi (DPI)", 1)}
            {nIn(bleed, setBleed, "Bleed tiap sisi (mm)", 0.5)}
          </div>
          <div className="text-[clamp(30px,5vw,46px)] leading-tight font-extrabold whitespace-nowrap">
            {outW.toLocaleString("id-ID")} × {outH.toLocaleString("id-ID")} px
          </div>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
            <dt className="text-mute">Ukuran dengan bleed</dt>
            <dd className="font-semibold">
              {dec(wi * 2.54)} × {dec(hi * 2.54)} cm
            </dd>
            <dt className="text-mute">Megapiksel</dt>
            <dd className="font-semibold">{dec((outW * outH) / 1e6)} MP</dd>
            <dt className="text-mute">Perkiraan file mentah (RGB)</dt>
            <dd className="font-semibold">{kb(outW * outH * 3)}</dd>
            <dt className="text-mute">Rasio</dt>
            <dd className="font-semibold">{w && h ? dec(w / h, 2) + " : 1" : "–"}</dd>
          </dl>
        </div>
        <div className="card p-4">
          <b className="block mb-3">Cek ketajaman gambar</b>
          <div className="mb-3 flex flex-wrap items-end gap-2.5">
            {nIn(pw, setPw, "Lebar gambar (px)", 1)}
            {nIn(ph, setPh, "Tinggi gambar (px)", 1)}
          </div>
          <p className="note mb-3">Ukuran cetak diambil dari kartu sebelah. Atau ambil ukuran dari file:</p>
          <input
            type="file"
            accept="image/*"
            className="mt-1.5 text-sm"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const bm = await createImageBitmap(f);
                setPw(bm.width);
                setPh(bm.height);
                bm.close();
              } catch {}
            }}
          />
          <div className="mt-4 text-[clamp(30px,5vw,46px)] leading-tight font-extrabold">{eff ? Math.round(eff) + " DPI" : "–"}</div>
          {eff > 0 && <div className={`mt-3 rounded-[10px] px-3 py-2.5 font-semibold ${verdict[0]}`}>{verdict[1]}</div>}
          {eff > 0 && (
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
              <dt className="text-mute">Ukuran cetak maks. di 150 DPI</dt>
              <dd className="font-semibold">
                {((pw / 150) * 2.54).toFixed(0)} × {((ph / 150) * 2.54).toFixed(0)} cm
              </dd>
              <dt className="text-mute">Ukuran cetak maks. di 300 DPI</dt>
              <dd className="font-semibold">
                {dec((pw / 300) * 2.54)} × {dec((ph / 300) * 2.54)} cm
              </dd>
              <dt className="text-mute">Rasio gambar vs cetak</dt>
              <dd className="font-semibold">{ratioDiff ? "Beda: sebagian gambar akan terpotong atau ada sisa" : "Sama"}</dd>
            </dl>
          )}
        </div>
      </div>

      <div className="card p-4">
        <p className="note mb-0">Patokan umum: banner/spanduk dilihat dari jauh cukup 72–100 DPI, X-banner dan poster 150 DPI, stiker, brosur dan kartu nama 300 DPI.</p>
      </div>
    </section>
  );
}
