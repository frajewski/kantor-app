import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { api } from "../api";
import { LineChart } from "../components/LineChart";
import { useI18n } from "../i18n";
import { fmtRate } from "../money";
import { c } from "../theme";
import type { HistoryPoint } from "../types";
import { Banner, Btn, Card, Chip, H, Loading, Muted, Screen } from "../ui";
import { useErrorText } from "../useErrorText";
import { daysAgo, isoDay } from "../utils";

export function RateDetailScreen({ route, navigation }: any) {
  const { code } = route.params as { code: string };
  const { t, lang } = useI18n(); const errText = useErrorText();
  const [days, setDays] = useState(30);
  const [points, setPoints] = useState<HistoryPoint[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    setPoints(null); setErr("");
    api.history(code, isoDay(daysAgo(days)), isoDay(new Date()))
      .then((r) => alive && setPoints(r.items)).catch((e) => alive && setErr(errText(e)));
    return () => { alive = false; };
  }, [code, days]);
  const last = points?.[points.length - 1];
  return (
    <Screen>
      <Card>
        <H>{t("chart")} · {code}/PLN</H>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[7, 30, 90].map((d) => <Chip key={d} testID={`days-${d}`} label={`${d} ${t("days")}`} selected={days === d} onPress={() => setDays(d)} />)}
        </View>
        {err ? <Banner kind="error" text={err} /> : !points ? <Loading /> : points.length === 0 ? <Muted>{t("noData")}</Muted> : (
          <>
            <LineChart labels={points.map((p) => p.effectiveDate)} series={[
              { name: "bid", color: c.sell, values: points.map((p) => Number(p.bid)) },
              { name: "ask", color: c.buy, values: points.map((p) => Number(p.ask)) },
            ]} />
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Text style={{ color: c.sell, fontWeight: "600" }}>● {t("bid")}</Text>
              <Text style={{ color: c.buy, fontWeight: "600" }}>● {t("ask")}</Text>
            </View>
            {last ? <Muted>{last.effectiveDate}: {fmtRate(last.bid, lang)} / {fmtRate(last.ask, lang)}</Muted> : null}
          </>
        )}
      </Card>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Btn testID="detail-buy" title={`${t("buy")} ${code}`} variant="buy" onPress={() => navigation.popTo("Tabs", { screen: "Exchange", params: { type: "BUY", currency: code } })} /></View>
        <View style={{ flex: 1 }}><Btn testID="detail-sell" title={`${t("sell")} ${code}`} variant="sell" onPress={() => navigation.popTo("Tabs", { screen: "Exchange", params: { type: "SELL", currency: code } })} /></View>
      </View>
    </Screen>
  );
}
