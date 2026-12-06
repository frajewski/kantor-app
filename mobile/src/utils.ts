/** Klucz idempotentnosci: 32 znaki hex. Jeden klucz = jedna proba operacji (ponowienie po bledzie sieci uzywa tego samego). */
export function newKey(): string {
  let s = "";
  for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
