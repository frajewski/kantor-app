/**
 * Arytmetyka kwot bez liczb zmiennoprzecinkowych (BigInt). Sluzy WYLACZNIE do podgladu kosztu;
 * ostateczny kurs i kwote ustala serwer.
 */
const pow10 = (n: number) => 10n ** BigInt(n);

/** "123.45" -> 12345n (grosze). Zwraca null dla niepoprawnego formatu (maks. 2 miejsca, przecinek lub kropka). */
export function parseCents(input: string): bigint | null {
  const s = input.trim().replace(",", ".");
  if (!/^\d{1,16}(\.\d{1,2})?$/.test(s)) return null;
  const [i, f = ""] = s.split(".");
  return BigInt(i) * 100n + BigInt(f.padEnd(2, "0"));
}

/** "4.450500" -> 4450500n (mikro-jednostki, 6 miejsc). */
export function parseMicro(rate: string): bigint {
  const [i, f = ""] = rate.split(".");
  return BigInt(i) * pow10(6) + BigInt(f.slice(0, 6).padEnd(6, "0"));
}

/** Kwota (grosze) x kurs (mikro) -> grosze, zaokraglenie half-up. */
export function convertCents(amountCents: bigint, rate: string): bigint {
  const prod = amountCents * parseMicro(rate); // jednostka 1e-8
  const div = pow10(6);
  return (prod + div / 2n) / div;
}

export function centsToString(c: bigint): string {
  const s = c.toString().padStart(3, "0");
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
}

/** Formatowanie do wyswietlania: separator tysiecy i przecinek dziesietny (pl) lub kropka (en). */
export function fmtAmount(value: string, lang: "pl" | "en" = "pl"): string {
  const [i, f] = value.split(".");
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, lang === "pl" ? " " : ",");
  return f !== undefined ? `${grouped}${lang === "pl" ? "," : "."}${f}` : grouped;
}

/** Kurs: obcina zbedne zera, ale zostawia min. 4 miejsca (JPY ma 6). */
export function fmtRate(rate: string, lang: "pl" | "en" = "pl"): string {
  const [i, f = ""] = rate.split(".");
  let t = f.replace(/0+$/, "");
  if (t.length < 4) t = t.padEnd(4, "0");
  return `${i}${lang === "pl" ? "," : "."}${t}`;
}
