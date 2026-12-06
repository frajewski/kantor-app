import { AppError } from "./errors";

export interface NbpRate { code: string; currency: string; bid: string; ask: string }
export interface NbpTable { tableNo: string; effectiveDate: string; rates: NbpRate[] }
export interface NbpQuote { tableNo: string; effectiveDate: string; bid: string; ask: string }

export interface NbpClient {
  fetchTableC(): Promise<NbpTable>;
  fetchSeries(code: string, from: string, to: string): Promise<NbpQuote[]>;
}

/** Klient API NBP (https://api.nbp.pl). Jedyne miejsce w systemie, ktore wola NBP. */
export class HttpNbpClient implements NbpClient {
  constructor(private baseUrl: string, private timeoutMs = 5000) {}

  private async get(path: string): Promise<Response> {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`${this.baseUrl}${path}`, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (res.status >= 500) throw new Error(`NBP HTTP ${res.status}`);
        return res;
      } catch (e) {
        lastErr = e;
      }
    }
    console.error("NBP:", lastErr);
    throw new AppError(503, "RATES_UNAVAILABLE", "API NBP jest chwilowo niedostepne");
  }

  async fetchTableC(): Promise<NbpTable> {
    const res = await this.get("/exchangerates/tables/c/?format=json");
    if (!res.ok) throw new AppError(503, "RATES_UNAVAILABLE", `NBP zwrocil HTTP ${res.status}`);
    const body = (await res.json()) as any[];
    const t = body[0];
    return {
      tableNo: t.no,
      effectiveDate: t.effectiveDate,
      rates: t.rates.map((r: any) => ({ code: r.code, currency: r.currency, bid: String(r.bid), ask: String(r.ask) })),
    };
  }

  /** Zakres jednego zapytania NBP to maks. 93 dni; 404 = brak notowan w przedziale. */
  async fetchSeries(code: string, from: string, to: string): Promise<NbpQuote[]> {
    const res = await this.get(`/exchangerates/rates/c/${code.toLowerCase()}/${from}/${to}/?format=json`);
    if (res.status === 404) return [];
    if (!res.ok) throw new AppError(503, "RATES_UNAVAILABLE", `NBP zwrocil HTTP ${res.status}`);
    const body = (await res.json()) as any;
    return body.rates.map((r: any) => ({ tableNo: r.no, effectiveDate: r.effectiveDate, bid: String(r.bid), ask: String(r.ask) }));
  }
}
