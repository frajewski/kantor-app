import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api } from "../api";
import { useI18n } from "../i18n";
import { fmtRate } from "../money";
import { c } from "../theme";
import type { CurrentRates } from "../types";
import { Banner, Card, Loading, Muted, Screen } from "../ui";
import { useErrorText } from "../useErrorText";

export function RatesScreen({ navigation }: any) {
  const { t, lang } = useI18n(); const errText = useErrorText();
  const [data, setData] = useState<CurrentRates | null>(null);
  const [err, setErr] = useState(""); const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true); setErr("");
    try { setData(await api.rates()); } catch (e) { setErr(errText(e)); } finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return (
    <Screen onRefresh={load} refreshing={refreshing}>
      {err ? <Banner kind="error" text={err} /> : null}
      {data?.stale ? <Banner text={t("staleBanner")} /> : null}
      {data ? <Muted>{t("table")} {data.tableNo} · {t("effective")} {data.effectiveDate}</Muted> : !err ? <Loading /> : null}
      {data?.rates.map((r) => (
        <Pressable key={r.code} testID={`rate-${r.code}`} onPress={() => navigation.navigate("RateDetail", { code: r.code, name: r.name })}>
          <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: "800", color: c.text }}>{r.code}</Text>
              <Muted>{r.name}</Muted>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: c.muted, fontSize: 11 }}>{t("bid")}</Text>
              <Text style={{ fontWeight: "700", color: c.sell }}>{fmtRate(r.bid, lang)}</Text>
            </View>
            <View style={{ alignItems: "flex-end", marginLeft: 18 }}>
              <Text style={{ color: c.muted, fontSize: 11 }}>{t("ask")}</Text>
              <Text style={{ fontWeight: "700", color: c.buy }}>{fmtRate(r.ask, lang)}</Text>
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
