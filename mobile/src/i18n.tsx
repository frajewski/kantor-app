import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { storage } from "./storage";

export type Lang = "pl" | "en";

const pl = {
  appName: "Kantor", login: "Zaloguj się", register: "Załóż konto", logout: "Wyloguj", email: "E-mail", password: "Hasło",
  firstName: "Imię", lastName: "Nazwisko", noAccount: "Nie masz konta? Zarejestruj się", haveAccount: "Masz już konto? Zaloguj się",
  passwordHint: "Min. 8 znaków", server: "Adres serwera", serverSave: "Zapisz", save: "Zapisz",
  tabRates: "Kursy", tabWallet: "Portfel", tabExchange: "Wymiana", tabHistory: "Historia", tabSettings: "Ustawienia",
  ratesTitle: "Aktualne kursy NBP", table: "Tabela", effective: "z dnia", bid: "Skup (bid)", ask: "Sprzedaż (ask)",
  staleBanner: "Kursy mogą być nieaktualne – NBP jest chwilowo niedostępne.", refreshing: "Odświeżanie…",
  buy: "Kup", sell: "Sprzedaj", chart: "Wykres kursu", days: "dni", noData: "Brak danych w tym okresie",
  wallet: "Portfel", estimated: "Szacunkowa wartość portfela", estimatedNote: "wg kursów skupu (bid)", topup: "Zasil konto",
  topupHint: "Symulowany przelew wirtualny", amountPln: "Kwota w PLN", doTopup: "Zasil", topupDone: "Konto zasilone",
  exchange: "Wymiana walut", operation: "Operacja", currency: "Waluta", amount: "Kwota", amountOf: "Ilość waluty",
  youPay: "Zapłacisz ok.", youGet: "Otrzymasz ok.", rateUsed: "Kurs orientacyjny", rateNote: "Ostateczny kurs ustala serwer w chwili transakcji.",
  confirm: "Potwierdź transakcję", done: "Transakcja wykonana", rateApplied: "Zastosowany kurs", newBalances: "Nowe salda",
  history: "Historia transakcji", all: "Wszystkie", typeTOPUP: "Zasilenie", typeBUY: "Kupno", typeSELL: "Sprzedaż",
  emptyHistory: "Brak transakcji", loadMore: "Wczytaj więcej", settings: "Ustawienia", language: "Język", account: "Konto",
  loading: "Ładowanie…", retry: "Spróbuj ponownie", from: "z",
  "err.NETWORK": "Brak połączenia z serwerem. Sprawdź adres serwera i sieć.",
  "err.VALIDATION_ERROR": "Nieprawidłowe dane. Sprawdź formularz.",
  "err.INVALID_CREDENTIALS": "Nieprawidłowy e-mail lub hasło.",
  "err.EMAIL_TAKEN": "Konto z tym adresem e-mail już istnieje.",
  "err.UNAUTHORIZED": "Sesja wygasła. Zaloguj się ponownie.",
  "err.INSUFFICIENT_FUNDS": "Niewystarczające środki na koncie.",
  "err.RATES_UNAVAILABLE": "Kursy są chwilowo niedostępne. Spróbuj później.",
  "err.CURRENCY_NOT_SUPPORTED": "Ta waluta nie jest obsługiwana.",
  "err.AMOUNT_TOO_SMALL": "Kwota jest zbyt mała (równowartość 0,00 PLN).",
  "err.TOO_MANY_REQUESTS": "Zbyt wiele prób. Spróbuj ponownie za chwilę.",
  "err.IDEMPOTENCY_KEY_REUSED": "Ta operacja została już zgłoszona. Odśwież i spróbuj ponownie.",
  "err.INTERNAL": "Błąd serwera. Spróbuj ponownie.",
  invalidAmount: "Podaj kwotę (maks. 2 miejsca po przecinku)",
};
const en: typeof pl = {
  appName: "Exchange", login: "Log in", register: "Create account", logout: "Log out", email: "E-mail", password: "Password",
  firstName: "First name", lastName: "Last name", noAccount: "No account? Sign up", haveAccount: "Already have an account? Log in",
  passwordHint: "Min. 8 characters", server: "Server address", serverSave: "Save", save: "Save",
  tabRates: "Rates", tabWallet: "Wallet", tabExchange: "Exchange", tabHistory: "History", tabSettings: "Settings",
  ratesTitle: "Current NBP rates", table: "Table", effective: "of", bid: "We buy (bid)", ask: "We sell (ask)",
  staleBanner: "Rates may be outdated – NBP is temporarily unavailable.", refreshing: "Refreshing…",
  buy: "Buy", sell: "Sell", chart: "Rate chart", days: "days", noData: "No data for this period",
  wallet: "Wallet", estimated: "Estimated portfolio value", estimatedNote: "at bid rates", topup: "Top up",
  topupHint: "Simulated virtual transfer", amountPln: "Amount in PLN", doTopup: "Top up", topupDone: "Account topped up",
  exchange: "Currency exchange", operation: "Operation", currency: "Currency", amount: "Amount", amountOf: "Currency amount",
  youPay: "You pay approx.", youGet: "You get approx.", rateUsed: "Indicative rate", rateNote: "The final rate is set by the server at execution time.",
  confirm: "Confirm transaction", done: "Transaction completed", rateApplied: "Applied rate", newBalances: "New balances",
  history: "Transaction history", all: "All", typeTOPUP: "Top-up", typeBUY: "Buy", typeSELL: "Sell",
  emptyHistory: "No transactions", loadMore: "Load more", settings: "Settings", language: "Language", account: "Account",
  loading: "Loading…", retry: "Try again", from: "from",
  "err.NETWORK": "Cannot reach the server. Check the server address and your network.",
  "err.VALIDATION_ERROR": "Invalid data. Please check the form.",
  "err.INVALID_CREDENTIALS": "Wrong e-mail or password.",
  "err.EMAIL_TAKEN": "An account with this e-mail already exists.",
  "err.UNAUTHORIZED": "Session expired. Please log in again.",
  "err.INSUFFICIENT_FUNDS": "Insufficient funds.",
  "err.RATES_UNAVAILABLE": "Rates are temporarily unavailable. Try again later.",
  "err.CURRENCY_NOT_SUPPORTED": "This currency is not supported.",
  "err.AMOUNT_TOO_SMALL": "Amount too small (worth 0.00 PLN).",
  "err.TOO_MANY_REQUESTS": "Too many attempts. Try again shortly.",
  "err.IDEMPOTENCY_KEY_REUSED": "This operation was already submitted. Refresh and try again.",
  "err.INTERNAL": "Server error. Please try again.",
  invalidAmount: "Enter an amount (max 2 decimal places)",
};

export type Key = keyof typeof pl;
const dict: Record<Lang, typeof pl> = { pl, en };

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (k: Key | string) => string }
const I18nContext = createContext<Ctx>({ lang: "pl", setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("pl");
  useEffect(() => { storage.get("lang").then((v) => { if (v === "pl" || v === "en") setLangState(v); }); }, []);
  const value = useMemo<Ctx>(() => ({
    lang,
    setLang: (l) => { setLangState(l); storage.set("lang", l); },
    t: (k) => (dict[lang] as Record<string, string>)[k] ?? k,
  }), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
export const useI18n = () => useContext(I18nContext);
