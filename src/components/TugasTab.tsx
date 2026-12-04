"use client";

import { useMemo, useRef, useState } from "react";
import { api, send } from "@/lib/client";
import { BASE_CATEGORIES, categoryColor } from "@/lib/categories";
import { dStr, fmtD } from "@/lib/absen";
import type { State, Todo } from "./types";

type Props = {
  state: State;
  setState: React.Dispatch<React.SetStateAction<State | null>>;
  saveSetting: (key: string, value: string) => void;
  onError: (m: string) => void;
};

const plusDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dStr(d);
};

export default function TugasTab({ state, setState, saveSetting, onError }: Props) {
  const cats = useMemo(() => {
    const seen = new Set<string>(BASE_CATEGORIES.map((c) => c.toLowerCase()));
    const out: string[] = [...BASE_CATEGORIES];
    for (const c of [...state.categories, ...state.todos.map((t) => t.category)]) {
      if (c && !seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        out.push(c);
      }
    }
    return out;
  }, [state.categories, state.todos]);

  const last = state.settings.tdLastCat;
  const [text, setText] = useState("");
  const [cat, setCat] = useState(cats.find((c) => c.toLowerCase() === (last || "").toLowerCase()) ?? "Desain");
  const [newCat, setNewCat] = useState("");
  const [due, setDue] = useState("");
  const [filter, setFilter] = useState<"aktif" | "selesai" | "semua">("aktif");
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const today = dStr(new Date());

  const update = (fn: (t: Todo[]) => Todo[]) => setState((s) => (s ? { ...s, todos: fn(s.todos) } : s));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const category = cat === "__new" ? newCat.trim() : cat;
    if (!text.trim()) return textRef.current?.focus();
    if (!category) return newRef.current?.focus();
    setBusy(true);
    try {
      const t = await api<Todo>("/api/todos", send("POST", { text, category, due: due || null }));
      setState((s) =>
        s
          ? {
              ...s,
              todos: [t, ...s.todos],
              categories: s.categories.some((c) => c.toLowerCase() === t.category.toLowerCase()) || BASE_CATEGORIES.some((c) => c.toLowerCase() === t.category.toLowerCase()) ? s.categories : [...s.categories, t.category],
            }
          : s,
      );
      setText("");
      setNewCat("");
      setDue("");
      setCat(t.category);
      saveSetting("tdLastCat", t.category);
      textRef.current?.focus();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(t: Todo) {
    update((l) => l.map((x) => (x.id === t.id ? { ...x, done: !t.done } : x)));
    try {
      await api(`/api/todos/${t.id}`, send("PATCH", { done: !t.done }));
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function remove(t: Todo) {
    update((l) => l.filter((x) => x.id !== t.id));
    try {
      await api(`/api/todos/${t.id}`, send("DELETE"));
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function clearDone() {
    update((l) => l.filter((x) => !x.done));
    try {
      await api("/api/todos?done=1", send("DELETE"));
    } catch (err) {
      onError((err as Error).message);
    }
  }

  const shown = state.todos
    .filter((t) => filter === "semua" || (filter === "aktif" ? !t.done : t.done))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.due || "9999").localeCompare(b.due || "9999") || b.id - a.id);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2">
        <h2 className="h2">Daftar Tugas</h2>
        <p className="text-mute">Catat pekerjaan desain, cetak, kaca dan toko. Tersimpan di Cloudflare R2, bisa dibuka dari perangkat mana saja.</p>
      </div>

      <form className="card p-4 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3" onSubmit={add}>
        <label className="field flex-col">
          Tugas
          <input ref={textRef} className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Contoh: desain banner promo vinyl 1×3 m" required />
        </label>
        <label className="field flex-col">
          Kategori
          <select
            className="input"
            value={cat}
            onChange={(e) => {
              setCat(e.target.value);
              if (e.target.value === "__new") setTimeout(() => newRef.current?.focus());
            }}
          >
            {cats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="__new">+ Kategori baru…</option>
          </select>
        </label>
        {cat === "__new" && (
          <label className="field flex-col">
            Kategori baru
            <input ref={newRef} className="input" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Misal: Pengiriman" />
          </label>
        )}
        <label className="field flex-col">
          Tenggat
          <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <div className="flex flex-col justify-end">
          <button className="btn w-full" disabled={busy}>
            Tambah
          </button>
        </div>
        <div className="col-span-full flex flex-wrap items-center gap-1.5">
          <span className="note">Tenggat cepat:</span>
          {[
            ["Hari ini", plusDays(0)],
            ["Besok", plusDays(1)],
            ["Tanpa tenggat", ""],
          ].map(([l, v]) => (
            <button key={l} type="button" className="chip" aria-pressed={due === v} onClick={() => setDue(v)}>
              {l}
            </button>
          ))}
        </div>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["aktif", "Belum selesai"],
            ["selesai", "Selesai"],
            ["semua", "Semua"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {l}
          </button>
        ))}
        <button className="chip" onClick={clearDone}>
          Hapus yang selesai
        </button>
      </div>

      <ul className="card p-0!">
        {!shown.length && <li className="p-4 text-mute">{filter === "selesai" ? "Belum ada tugas selesai." : "Tidak ada tugas. Tambahkan di atas."}</li>}
        {shown.map((t) => {
          const over = t.due && !t.done && t.due < today;
          const isToday = t.due === today;
          return (
            <li key={t.id} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0">
              <input type="checkbox" className="size-5.5 flex-none accent-brown" checked={t.done} onChange={() => toggle(t)} aria-label="Tandai selesai" />
              <span className={`flex-1 ${t.done ? "text-mute line-through" : ""}`}>
                {t.text}
                <span className="block text-[13px] text-mute">
                  <span className="mr-1.5 inline-block rounded-full px-2 text-xs font-bold text-[#13242e]" style={{ background: categoryColor(t.category) }}>
                    {t.category}
                  </span>
                  {t.due && (
                    <span className={over ? "font-bold text-mag" : isToday ? "font-bold text-brown" : ""}>
                      {over ? "Lewat: " : isToday ? "Hari ini · " : "Tenggat "}
                      {fmtD(t.due)}
                    </span>
                  )}
                </span>
              </span>
              <button className="min-h-9 rounded-lg border border-line px-2.5 text-[13px] text-mute" onClick={() => remove(t)} aria-label="Hapus tugas">
                Hapus
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
