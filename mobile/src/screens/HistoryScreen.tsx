import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { api } from "../api";
import { useI18n } from "../i18n";
import { fmtAmount, fmtRate } from "../money";
import { c } from "../theme";
import type { Tx, TxType } from "../types";
import { Banner, Btn, Card, Chip, Muted } from "../ui";
import { useErrorText } from "../useErrorText";

export function HistoryScreen() {
  const { t, lang } = useI18n(); const errText = useErrorText();
  const [filter, setFilter] = useState<TxType | undefined>(undefined);
  const [items, setItems] = useState<Tx[]>([]); const [page, setPage] = useState(1); const [total, setTotal] = useState(0);
  const [err, setErr] = useState(""); const [loading, setLoading] = useState(false);

  const load = useCallback(async (p: number, f: TxType | undefined, replace: boolean) => {
    setLoading(true);
    try {
      const r = await api.transactions(p, f);
      setItems((prev) => (replace ? r.items : [...prev, ...r.items])); setPage(p); setTotal(r.total); setErr("");
    } catch (e) { setErr(errText(e)); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(1, filter, true); }, [load, filter]));

  const label = (x: Tx) => {
    if (x.type === "TOPUP") return `+${fmtAmount(x.targetAmount, lang)} PLN`;
    if (x.type === "BUY") return `+${fmtAmount(x.targetAmount, lang)} ${x.targetCurrency}  (−${fmtAmount(x.sourceAmount, lang)} PLN)`;
    return `−${fmtAmount(x.sourceAmount, lang)} ${x.sourceCurrency}  (+${fmtAmount(x.targetAmount, lang)} PLN)`;
  };
  const color = (tp: TxType) => (tp === "BUY" ? c.buy : tp === "SELL" ? c.sell : c.primary);

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, gap: 10 }}
      data={items} keyExtractor={(x) => x.id}
      refreshing={loading && page === 1} onRefresh={() => load(1, filter, true)}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 4 }}>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Chip testID="f-all" label={t("all")} selected={!filter} onPress={() => setFilter(undefined)} />
            {(["TOPUP", "BUY", "SELL"] as TxType[]).map((tp) => <Chip key={tp} testID={`f-${tp}`} label={t(`type${tp}`)} selected={filter === tp} onPress={() => setFilter(tp)} />)}
          </View>
          {err ? <Banner kind="error" text={err} /> : null}
        </View>
      }
      ListEmptyComponent={!loading && !err ? <Muted style={{ textAlign: "center", marginTop: 30 }}>{t("emptyHistory")}</Muted> : undefined}
      renderItem={({ item: x }) => (
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "800", color: color(x.type) }}>{t(`type${x.type}`)}</Text>
            <Muted>{new Date(x.createdAt).toLocaleString(lang === "pl" ? "pl-PL" : "en-GB")}</Muted>
          </View>
          <Text style={{ color: c.text, fontSize: 15 }}>{label(x)}</Text>
          {x.exchangeRate ? <Muted>{t("rateApplied")}: {fmtRate(x.exchangeRate, lang)} · {x.nbpTableNo} ({x.rateEffectiveDate})</Muted> : null}
        </Card>
      )}
      ListFooterComponent={items.length < total ? <Btn title={t("loadMore")} variant="ghost" loading={loading} onPress={() => load(page + 1, filter, false)} /> : undefined}
    />
  );
}
