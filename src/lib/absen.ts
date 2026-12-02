// Parsing and calculation for the weekly attendance recap.
// Input: text lines from the Attendance Management export (PDF/Excel/CSV),
// each like "Nama 16/11/2026 08:19 08:30".

export type Rec = { name: string; date: string; times: string[] };
export type TextItem = { str: string; x: number; y: number };

export const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export const pad = (n: number | string) => String(n).padStart(2, "0");
export const keyOf = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();
export const dObj = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const dStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fmtD = (s: string) => {
  const d = dObj(s);
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
};
export const mins = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const num = (v: number) => String(v).replace(".", ",");

/** Groups PDF text items into lines (top to bottom, left to right). */
export function itemsToLines(pages: TextItem[][]) {
  const out: string[] = [];
  for (const items of pages) {
    const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
    for (const it of items) {
      const s = (it.str || "").trim();
      if (!s) continue;
      let r = rows.find((r) => Math.abs(r.y - it.y) < 3);
      if (!r) {
        r = { y: it.y, parts: [] };
        rows.push(r);
      }
      r.parts.push({ x: it.x, s });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) out.push(r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(" "));
  }
  return out;
}

const RX = /^(.+?)\s+(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\s+((?:\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*)+)$/;
const RX_ISO = /^(.+?)\s+(\d{4})-(\d{1,2})-(\d{1,2})\s+((?:\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*)+)$/;

export function parseLines(lines: string[]) {
  const recs: Rec[] = [];
  let skipped = 0;
  for (const raw of lines) {
    const l = raw
      .replace(/\s+/g, " ")
      .replace(/\b(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([AaPp])\.?[Mm]\.?/g, (_, h, m, ap) => {
        let hh = Number(h) % 12;
        if (ap.toLowerCase() === "p") hh += 12;
        return `${pad(hh)}:${m}`;
      })
      .trim();
    if (!l) continue;
    let name: string, d: string, mo: string, y: string, t: string;
    let m = l.match(RX);
    if (m) [, name, d, mo, y, t] = m;
    else if ((m = l.match(RX_ISO))) [, name, y, mo, d, t] = m;
    else {
      skipped++;
      continue;
    }
    const times = t
      .trim()
      .split(/\s+/)
      .map((x) => {
        const [h, mi] = x.split(/[:.]/);
        return pad(+h) + ":" + mi;
      });
    recs.push({ name: name.trim(), date: `${y}-${pad(+mo)}-${pad(+d)}`, times });
  }
  return { recs, skipped };
}

export type Rules = { jam: string; siang: string; pulang: string };
export type DayVal = { v: number; auto: number; why: string; man: boolean };
export type Person = {
  key: string;
  name: string;
  days: Record<string, string[]>;
  vals: Record<string, DayVal | null>;
  hk: number;
};

/** Value of one day: 1, 0.5 or 0 — automatic, unless a manual override exists. */
export function dayValue(times: string[], rules: Rules, override: number | undefined): DayVal {
  let auto = 1;
  let why = "";
  if (rules.siang && times[0] >= rules.siang) {
    auto = 0.5;
    why = "masuk siang";
  } else if (rules.pulang && times.length > 1) {
    const last = times[times.length - 1];
    if (last < rules.pulang && mins(last) - mins(times[0]) >= 60) {
      auto = 0.5;
      why = "pulang " + last;
    }
  }
  return { v: override === undefined ? auto : override, auto, why, man: override !== undefined };
}

export function buildRecap(recs: Rec[], rules: Rules, overrides: Record<string, number>) {
  const people = new Map<string, Person>();
  for (const r of recs) {
    const k = keyOf(r.name);
    if (!people.has(k)) people.set(k, { key: k, name: r.name, days: {}, vals: {}, hk: 0 });
    const p = people.get(k)!;
    p.days[r.date] = [...(p.days[r.date] || []), ...r.times].sort();
  }
  const dates = recs.map((r) => r.date).sort();
  const cols: string[] = [];
  if (dates.length)
    for (let d = dObj(dates[0]); d <= dObj(dates[dates.length - 1]); d.setDate(d.getDate() + 1)) cols.push(dStr(d));
  const list = [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
  for (const p of list) {
    for (const c of cols) {
      const t = p.days[c];
      const v = t ? dayValue(t, rules, overrides[`${p.key}|${c}`]) : null;
      p.vals[c] = v;
      if (v) p.hk += v.v;
    }
  }
  return { list, cols };
}

export const nextOverride = (cur: number | undefined): number | null =>
  cur === undefined ? 1 : cur === 1 ? 0.5 : cur === 0.5 ? 0 : null;
