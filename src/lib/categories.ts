export const BASE_CATEGORIES = ["Desain", "Cetak", "Toko", "Kaca", "Lainnya"] as const;

const COLORS: Record<string, string> = {
  desain: "#dbeafe",
  cetak: "#fde9d3",
  toko: "#dcf1e2",
  kaca: "#e4e1fb",
  lainnya: "#e9ebef",
};

export function categoryColor(c: string) {
  const k = (c || "").toLowerCase();
  if (COLORS[k]) return COLORS[k];
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 45% 88%)`;
}
