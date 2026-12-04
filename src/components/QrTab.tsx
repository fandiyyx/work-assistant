"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { saveBlob } from "@/lib/client";

type Props = { settings: Record<string, string>; saveSetting: (k: string, v: string) => void };

export default function QrTab({ settings, saveSetting }: Props) {
  const [type, setType] = useState<"wa" | "url">("wa");
  const [no, setNo] = useState(settings.qrNo ?? "");
  const [pesan, setPesan] = useState("");
  const [text, setText] = useState("");
  const [label, setLabel] = useState(settings.qrLabel ?? "");
  const [size, setSize] = useState(1200);
  const [color, setColor] = useState("#13242e");
  const cvRef = useRef<HTMLCanvasElement>(null);

  const data = (() => {
    if (type === "wa") {
      let n = no.replace(/\D/g, "");
      if (!n) return "";
      if (n.startsWith("0")) n = "62" + n.slice(1);
      return "https://wa.me/" + n + (pesan.trim() ? "?text=" + encodeURIComponent(pesan.trim()) : "");
    }
    return text.trim();
  })();

  const draw = useCallback(
    (cv: HTMLCanvasElement, S: number) => {
      const cx = cv.getContext("2d")!;
      if (!data) {
        cv.width = cv.height = 300;
        cx.fillStyle = "#fff";
        cx.fillRect(0, 0, 300, 300);
        cx.fillStyle = "#99aaaa";
        cx.font = "16px Overpass, sans-serif";
        cx.textAlign = "center";
        cx.fillText("Isi nomor atau link", 150, 150);
        return false;
      }
      qrcode.stringToBytes = (str: string) => Array.from(new TextEncoder().encode(str)); // UTF-8
      const q = qrcode(0, "M");
      q.addData(data, "Byte");
      q.make();
      const n = q.getModuleCount();
      const cell = Math.floor(S / (n + 8));
      const qz = cell * 4;
      const side = cell * n + qz * 2;
      const lh = label.trim() ? Math.round(side * 0.12) : 0;
      cv.width = side;
      cv.height = side + lh;
      cx.fillStyle = "#fff";
      cx.fillRect(0, 0, cv.width, cv.height);
      cx.fillStyle = color;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) cx.fillRect(qz + c * cell, qz + r * cell, cell, cell);
      if (lh) {
        cx.font = `800 ${Math.round(lh * 0.5)}px Overpass, Arial, sans-serif`;
        cx.textAlign = "center";
        cx.textBaseline = "middle";
        cx.fillText(label.trim(), side / 2, side + lh * 0.3, side - qz);
      }
      return true;
    },
    [data, label, color],
  );

  useEffect(() => {
    if (cvRef.current) draw(cvRef.current, 600);
  }, [draw]);

  async function download() {
    const cv = document.createElement("canvas");
    if (!draw(cv, size)) return;
    const blob = await new Promise<Blob>((r) => cv.toBlob((b) => r(b!), "image/png"));
    saveBlob(`QR-${type === "wa" ? "WhatsApp" : "link"}-${cv.width}px.png`, blob);
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2">
        <h2 className="h2">QR Code</h2>
        <p className="text-mute">Buat QR untuk brosur, stiker, nota atau katalog: WhatsApp toko, lokasi, atau link apa saja.</p>
      </div>

      <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))]">
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            <button className="chip" aria-pressed={type === "wa"} onClick={() => setType("wa")}>
              WhatsApp
            </button>
            <button className="chip" aria-pressed={type === "url"} onClick={() => setType("url")}>
              Link / teks
            </button>
          </div>
          {type === "wa" ? (
            <>
              <label className="field mb-3">
                Nomor WhatsApp
                <input className="input" inputMode="tel" placeholder="0812xxxxxxx" value={no} onChange={(e) => setNo(e.target.value)} onBlur={() => saveSetting("qrNo", no)} />
              </label>
              <label className="field mb-3">
                Pesan pembuka (opsional)
                <input className="input" placeholder="Halo Toko Mantap, saya mau tanya harga…" value={pesan} onChange={(e) => setPesan(e.target.value)} />
              </label>
            </>
          ) : (
            <label className="field mb-3">
              Link atau teks
              <input className="input" placeholder="https://maps.app.goo.gl/… atau link katalog" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
          )}
          <label className="field mb-3">
            Tulisan di bawah QR (opsional)
            <input className="input" placeholder="Scan untuk chat WhatsApp" value={label} onChange={(e) => setLabel(e.target.value)} onBlur={() => saveSetting("qrLabel", label)} />
          </label>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="field flex-[1_1_120px]">
              Ukuran
              <select className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>
                <option value={600}>600 px</option>
                <option value={1200}>1200 px (cetak)</option>
                <option value={2400}>2400 px (besar)</option>
              </select>
            </label>
            <label className="field">
              Warna
              <input type="color" className="input w-16 p-0.5" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
          </div>
          <button className="btn w-full" disabled={!data} onClick={download}>
            Unduh PNG
          </button>
        </div>
        <div className="flex min-h-70 items-center justify-center rounded-xl bg-white p-4">
          <canvas ref={cvRef} width={300} height={300} className="h-auto max-w-full [image-rendering:pixelated]" aria-label="Pratinjau QR code" />
        </div>
      </div>
    </section>
  );
}
