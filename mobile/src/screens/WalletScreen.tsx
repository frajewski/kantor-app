import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { api } from "../api";
import { useI18n } from "../i18n";
import { fmtAmount, parseCents } from "../money";
import { c } from "../theme";
import type { WalletData } from "../types";
import { Banner, Btn, Card, Chip, Field, H, Loading, Muted, Screen } from "../ui";
import { useErrorText } from "../useErrorText";
import { newKey } from "../utils";

export function WalletScreen() {
  const { t, lang } = useI18n(); const errText = useErrorText();
  const [w, setW] = useState<WalletData | null>(null);
  const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const [amount, setAmount] = useState(""); const [busy, setBusy] = useState(false); const [refreshing, setRefreshing] = useState(false);
  const key = useRef(newKey());
  const load = useCallback(async () => {
    setRefreshing(true);
    try { setW(await api.wallet()); setErr(""); } catch (e) { setErr(errText(e)); } finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const valid = parseCents(amount) !== null && parseCents(amount)! > 0n;
  const topup = async () => {
    setBusy(true); setErr(""); setOk("");
    try {
      const r = await api.topup(amount.trim().replace(",", "."), key.current);
      setW((p) => ({ balances: r.balances, estimatedTotalPln: p?.estimatedTotalPln ?? null }));
      setOk(t("topupDone")); setAmount(""); key.current = newKey(); // nowa operacja = nowy klucz
      load();
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }  // przy bledzie ten sam klucz: ponowienie jest bezpieczne
  };
  return (
    <Screen onRefresh={load} refreshing={refreshing}>
      {!w && !err ? <Loading /> : null}
      {w ? (
        <>
          <Card style={{ backgroundColor: c.primary }}>
            <Text style={{ color: "#C9D5EE", fontSize: 13 }}>{t("estimated")}</Text>
            <Text testID="total" style={{ color: "#fff", fontSize: 30, fontWeight: "800" }}>
              {w.estimatedTotalPln ? `${fmtAmount(w.estimatedTotalPln, lang)} PLN` : "—"}
            </Text>
            <Text style={{ color: "#C9D5EE", fontSize: 12 }}>{t("estimatedNote")}</Text>
          </Card>
          <Card>
            <H>{t("wallet")}</H>
            {w.balances.map((b) => (
              <View key={b.currency} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
                <Text style={{ fontWeight: "700", color: c.text }}>{b.currency}</Text>
                <Text testID={`bal-${b.currency}`} style={{ color: c.text }}>{fmtAmount(b.amount, lang)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Card>
        <H>{t("topup")}</H>
        <Muted>{t("topupHint")}</Muted>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {["100", "500", "1000"].map((v) => <Chip key={v} label={v} selected={amount === v} onPress={() => setAmount(v)} />)}
        </View>
        <Field testID="topup-amount" label={t("amountPln")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00"
          error={amount && !valid ? t("invalidAmount") : undefined} />
        {ok ? <Banner kind="ok" text={ok} /> : null}
        {err ? <Banner kind="error" text={err} /> : null}
        <Btn testID="topup-btn" title={t("doTopup")} onPress={topup} loading={busy} disabled={!valid} />
      </Card>
    </Screen>
  );
}
