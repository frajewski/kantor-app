/**
 * Lokalna atrapa API NBP (ten sam format JSON) - do demo offline i testow recznych.
 * Uruchomienie: npm run fake-nbp   ->  w .env ustaw NBP_BASE_URL=http://localhost:4000/api
 */
import http from "http";

const BASE: Record<string, [string, number, number]> = {
  USD: ["dolar amerykański", 3.9453, 4.0251], AUD: ["dolar australijski", 2.6799, 2.7341], CAD: ["dolar kanadyjski", 2.7724, 2.8284],
  EUR: ["euro", 4.3623, 4.4505], HUF: ["forint (Węgry)", 0.011945, 0.012187], CHF: ["frank szwajcarski", 4.7163, 4.8115],
  GBP: ["funt szterling", 5.2259, 5.3315], JPY: ["jen (Japonia)", 0.024685, 0.025183], CZK: ["korona czeska", 0.1786, 0.1822],
  DKK: ["korona duńska", 0.5835, 0.5953], NOK: ["korona norweska", 0.4137, 0.4221], SEK: ["korona szwedzka", 0.3927, 0.4007],
  XDR: ["SDR (MFW)", 5.3116, 5.419],
};
const iso = (d: Date) => d.toISOString().slice(0, 10);
const prec = (v: number) => (v < 0.1 ? 6 : 4);
const lastWorkday = (d = new Date()) => { const x = new Date(d); while ([0, 6].includes(x.getUTCDay())) x.setUTCDate(x.getUTCDate() - 1); return x; };

http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  let m: RegExpMatchArray | null;
  if (url.pathname.startsWith("/api/exchangerates/tables/c")) {
    const eff = iso(lastWorkday());
    return send(200, [{ table: "C", no: `222/C/NBP/${eff.slice(0, 4)}`, tradingDate: eff, effectiveDate: eff,
      rates: Object.entries(BASE).map(([code, [currency, bid, ask]]) => ({ currency, code, bid, ask })) }]);
  }
  if ((m = url.pathname.match(/^\/api\/exchangerates\/rates\/c\/(\w+)\/(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})\/?$/))) {
    const b = BASE[m[1].toUpperCase()];
    if (!b) return send(404, "404 NotFound");
    const rates = [];
    for (let d = new Date(m[2] + "T00:00:00Z"); d <= new Date(m[3] + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
      if ([0, 6].includes(d.getUTCDay())) continue;
      const k = Math.floor(d.getTime() / 864e5);
      const f = 1 + Math.sin(k / 6) * 0.015 + Math.sin(k / 2.3) * 0.004; // deterministyczny "szum"
      rates.push({ no: `${k % 250}/C/NBP/${d.getUTCFullYear()}`, effectiveDate: iso(d), bid: +(b[1] * f).toFixed(prec(b[1])), ask: +(b[2] * f).toFixed(prec(b[1])) });
    }
    return rates.length ? send(200, { table: "C", currency: b[0], code: m[1].toUpperCase(), rates }) : send(404, "404 NotFound");
  }
  send(404, "404 NotFound");
}).listen(Number(process.env.FAKE_NBP_PORT ?? 4000), () => console.log("Atrapa NBP na :4000"));
