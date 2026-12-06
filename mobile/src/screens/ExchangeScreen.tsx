import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { api } from "../api";
import { useI18n } from "../i18n";
import { centsToString, convertCents, fmtAmount, fmtRate, parseCents } from "../money";
import { c } from "../theme";
import type { CurrentRates, TxResult, WalletData } from "../types";
import { Banner, Btn, Card, Chip, H, Loading, Muted, Screen } from "../ui";
import { Field } from "../ui";
import { useErrorText } from "../useErrorText";
import { newKey } from "../utils";

export function ExchangeScreen({ route }: any) {
  const { t, lang } = useI18n(); const errText = useErrorText();
  const [type, setType] = useState<"BUY" | "SELL">("BUY");
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [rates, setRates] = useState<CurrentRates | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TxResult | null>(null);
  const key = useRef(newKey());

  useEffect(() => {
    const p = route.params;
    if (p?.type) setType(p.type);
    if (p?.currency) setCode(p.currency);
    if (p?.type || p?.currency) { setResult(null); setAmount(""); }
  }, [route.params]);

  const load = useCallback(async () => {
    try {
      const [r, w] = await Promise.all([api.rates(), api.wallet()]);
      setRates(r); setWallet(w); setErr("");
      setCode((cur) => cur || r.rates[0]?.code || "");
    } catch (e) { setErr(errText(e)); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const rate = rates?.rates.find((r) => r.code === code);
  const cents = parseCents(amount);
  const valid = !!cents && cents > 0n;
  const applied = rate ? (type === "BUY" ? rate.ask : rate.bid) : null;
  const pln = valid && applied ? convertCents(cents!, applied) : null;
  const bal = (cur: string) => wallet?.balances.find((b) => b.currency === cur)?.amount ?? "0.00";
  const avail = type === "BUY" ? { cur: "PLN", v: bal("PLN") } : { cur: code, v: bal(code) };

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const r = await api.trade(type, code, amount.trim().replace(",", "."), key.current);
      setResult(r); setWallet((w) => (w ? { ...w, balances: r.balances } : w));
      setAmount(""); key.current = newKey();
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };

  if (!rates && !err) return <Screen><Loading /></Screen>;
  return (
    <Screen>
      <Card>
        <H>{t("operation")}</H>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip testID="type-buy" label={t("buy")} selected={type === "BUY"} onPress={() => { setType("BUY"); setResult(null); }} />
          <Chip testID="type-sell" label={t("sell")} selected={type === "SELL"} onPress={() => { setType("SELL"); setResult(null); }} />
        </View>
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: "600" }}>{t("currency")}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {rates?.rates.map((r) => <Chip key={r.code} testID={`cur-${r.code}`} label={r.code} selected={code === r.code} onPress={() => { setCode(r.code); setResult(null); }} />)}
        </ScrollView>
        <Field testID="trade-amount" label={`${t("amountOf")} (${code})`} value={amount} onChangeText={(v) => { setAmount(v); setResult(null); }} keyboardType="decimal-pad" placeholder="0,00"
          error={amount && !valid ? t("invalidAmount") : undefined} />
        <Muted>{`${avail.cur}: ${fmtAmount(avail.v, lang)}`}</Muted>
      </Card>

      {pln && applied ? (
        <Card>
          <Text style={{ color: c.muted }}>{type === "BUY" ? t("youPay") : t("youGet")}</Text>
          <Text testID="preview" style={{ fontSize: 26, fontWeight: "800", color: type === "BUY" ? c.sell : c.buy }}>{fmtAmount(centsToString(pln), lang)} PLN</Text>
          <Muted>{t("rateUsed")} ({type === "BUY" ? t("ask") : t("bid")}): {fmtRate(applied, lang)}</Muted>
          <Muted>{t("rateNote")}</Muted>
        </Card>
      ) : null}

      {err ? <Banner kind="error" text={err} /> : null}
      <Btn testID="confirm" title={`${t("confirm")} — ${type === "BUY" ? t("buy") : t("sell")} ${code}`} variant={type === "BUY" ? "buy" : "sell"}
        onPress={submit} loading={busy} disabled={!valid || !rate} />

      {result ? (
        <Card style={{ backgroundColor: c.okBg }}>
          <H>✓ {t("done")}</H>
          <Text testID="result-line" style={{ color: c.text }}>
            {result.transaction.type === "BUY"
              ? `${fmtAmount(result.transaction.targetAmount, lang)} ${result.transaction.targetCurrency} ← ${fmtAmount(result.transaction.sourceAmount, lang)} PLN`
              : `${fmtAmount(result.transaction.sourceAmount, lang)} ${result.transaction.sourceCurrency} → ${fmtAmount(result.transaction.targetAmount, lang)} PLN`}
          </Text>
          <Muted>{t("rateApplied")}: {fmtRate(result.transaction.exchangeRate ?? "0", lang)} · {result.transaction.nbpTableNo}</Muted>
        </Card>
      ) : null}
    </Screen>
  );
}
