import React, { useState } from "react";
import { View } from "react-native";
import { api } from "../api";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { Btn, Card, Chip, Field, H, Muted, Screen } from "../ui";

export function SettingsScreen() {
  const { t, lang, setLang } = useI18n(); const { user, signOut } = useAuth();
  const [url, setUrl] = useState(api.baseUrl); const [saved, setSaved] = useState(false);
  return (
    <Screen>
      <Card>
        <H>{t("account")}</H>
        <Muted>{user?.firstName} {user?.lastName}</Muted>
        <Muted>{user?.email}</Muted>
      </Card>
      <Card>
        <H>{t("language")}</H>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip testID="lang-pl" label="Polski" selected={lang === "pl"} onPress={() => setLang("pl")} />
          <Chip testID="lang-en" label="English" selected={lang === "en"} onPress={() => setLang("en")} />
        </View>
      </Card>
      <Card>
        <H>{t("server")}</H>
        <Field label={t("server")} value={url} onChangeText={(v) => { setUrl(v); setSaved(false); }} keyboardType="url" />
        <Btn title={saved ? "✓" : t("save")} variant="ghost" onPress={async () => { await api.setBaseUrl(url); setSaved(true); }} />
      </Card>
      <Btn testID="logout" title={t("logout")} variant="sell" onPress={signOut} />
    </Screen>
  );
}
