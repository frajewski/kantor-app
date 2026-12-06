import { DEFAULT_API_URL } from "./config";
import { storage } from "./storage";
import type { CurrentRates, HistoryPoint, Rate, TxPage, TxResult, TxType, User, WalletData } from "./types";

export class ApiError extends Error {
  constructor(public code: string, message: string, public status = 0) { super(message); }
}

interface Tokens { accessToken: string; refreshToken: string }

/** Klient REST. Dolacza JWT, a po 401 raz probuje odswiezyc sesje (rotacja refresh tokenu, jedno rownolegle odswiezanie). */
class Api {
  baseUrl = DEFAULT_API_URL;
  private tokens: Tokens | null = null;
  private refreshing: Promise<boolean> | null = null;
  onAuthLost: () => void = () => {};

  async init(): Promise<User | null> {
    const url = await storage.get("apiUrl");
    if (url) this.baseUrl = url;
    const a = await storage.get("accessToken"); const r = await storage.get("refreshToken");
    if (!a || !r) return null;
    this.tokens = { accessToken: a, refreshToken: r };
    try { return await this.me(); } catch { await this.clearTokens(); return null; }
  }

  async setBaseUrl(url: string) {
    this.baseUrl = url.trim().replace(/\/+$/, "");
    await storage.set("apiUrl", this.baseUrl);
  }

  private async saveTokens(t: Tokens) {
    this.tokens = t;
    await storage.set("accessToken", t.accessToken); await storage.set("refreshToken", t.refreshToken);
  }
  private async clearTokens() {
    this.tokens = null;
    await storage.remove("accessToken"); await storage.remove("refreshToken");
  }

  private async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, auth = true): Promise<Response> {
    const h: Record<string, string> = { Accept: "application/json", ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (auth && this.tokens) h.Authorization = `Bearer ${this.tokens.accessToken}`;
    try {
      return await fetch(`${this.baseUrl}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError("NETWORK", "Network error");
    }
  }

  private async tryRefresh(): Promise<boolean> {
    if (!this.tokens) return false;
    if (!this.refreshing) {
      const rt = this.tokens.refreshToken;
      this.refreshing = (async () => {
        const res = await this.raw("POST", "/auth/refresh", { refreshToken: rt }, {}, false).catch(() => null);
        if (!res || !res.ok) return false;
        await this.saveTokens(await res.json());
        return true;
      })().finally(() => { this.refreshing = null; });
    }
    return this.refreshing;
  }

  async request<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>, auth = true): Promise<T> {
    let res = await this.raw(method, path, body, headers, auth);
    if (res.status === 401 && auth && this.tokens) {
      if (await this.tryRefresh()) res = await this.raw(method, path, body, headers, auth);
      else { await this.clearTokens(); this.onAuthLost(); }
    }
    if (res.status === 204) return undefined as T;
    let data: any = null;
    try { data = await res.json(); } catch { /* brak tresci */ }
    if (!res.ok) throw new ApiError(data?.error?.code ?? "INTERNAL", data?.error?.message ?? `HTTP ${res.status}`, res.status);
    return data as T;
  }

  // --- uwierzytelnianie ---
  async register(p: { email: string; password: string; firstName: string; lastName: string }) {
    await this.request("POST", "/auth/register", p, undefined, false);
    return this.login(p.email, p.password);
  }
  async login(email: string, password: string): Promise<User> {
    const t = await this.request<Tokens>("POST", "/auth/login", { email, password }, undefined, false);
    await this.saveTokens(t);
    return this.me();
  }
  async logout() {
    const rt = this.tokens?.refreshToken;
    try { if (rt) await this.request("POST", "/auth/logout", { refreshToken: rt }); } catch { /* wylogowanie lokalne i tak nastapi */ }
    await this.clearTokens();
  }
  me() { return this.request<User>("GET", "/me"); }

  // --- dane ---
  rates() { return this.request<CurrentRates>("GET", "/rates"); }
  history(code: string, from: string, to: string) {
    return this.request<{ code: string; items: HistoryPoint[] }>("GET", `/rates/${code}/history?from=${from}&to=${to}`);
  }
  wallet() { return this.request<WalletData>("GET", "/wallet"); }
  topup(amount: string, key: string) { return this.request<TxResult>("POST", "/wallet/topup", { amount }, { "Idempotency-Key": key }); }
  trade(type: Exclude<TxType, "TOPUP">, currency: string, amount: string, key: string) {
    return this.request<TxResult>("POST", "/transactions", { type, currency, amount }, { "Idempotency-Key": key });
  }
  transactions(page: number, type?: TxType) {
    const q = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (type) q.set("type", type);
    return this.request<TxPage>("GET", `/transactions?${q}`);
  }
}

export const api = new Api();
export type { Rate };
