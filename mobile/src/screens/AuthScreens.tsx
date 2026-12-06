import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { api } from "../api";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { c } from "../theme";
import { Banner, Btn, Card, Field, Muted, Screen } from "../ui";
import { useErrorText } from "../useErrorText";

function ServerField() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(api.baseUrl);
  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={() => setOpen(!open)}><Muted>⚙ {t("server")}: {api.baseUrl}</Muted></Pressable>
      {open ? (
        <Card>
          <Field testID="server-url" label={t("server")} value={url} onChangeText={setUrl} keyboardType="url" />
          <Btn title={t("serverSave")} variant="ghost" onPress={() => { api.setBaseUrl(url); setOpen(false); }} />
        </Card>
      ) : null}
    </View>
  );
}

export function LoginScreen({ navigation }: any) {
  const { t } = useI18n(); const { signIn } = useAuth(); const errText = useErrorText();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const submit = async () => {
    setBusy(true); setErr("");
    try { await signIn(email.trim(), password); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Screen contentStyle={{ paddingTop: 40 }}>
      <Text style={{ fontSize: 28, fontWeight: "800", color: c.primary }}>{t("appName")}</Text>
      <Muted>NBP · PLN ⇄ USD, EUR, GBP, CHF…</Muted>
      <Card>
        <Field testID="email" label={t("email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
        <Field testID="password" label={t("password")} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
        {err ? <Banner kind="error" text={err} /> : null}
        <Btn testID="login-btn" title={t("login")} onPress={submit} loading={busy} disabled={!email || !password} />
      </Card>
      <Pressable testID="to-register" onPress={() => navigation.navigate("Register")}><Text style={{ color: c.primary, textAlign: "center", fontWeight: "600" }}>{t("noAccount")}</Text></Pressable>
      <ServerField />
    </Screen>
  );
}

export function RegisterScreen({ navigation }: any) {
  const { t } = useI18n(); const { signUp } = useAuth(); const errText = useErrorText();
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", password: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const pwShort = f.password.length > 0 && f.password.length < 8;
  const submit = async () => {
    setBusy(true); setErr("");
    try { await signUp({ ...f, email: f.email.trim() }); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Card>
        <Field testID="reg-first" label={t("firstName")} value={f.firstName} onChangeText={set("firstName")} autoCapitalize="words" />
        <Field testID="reg-last" label={t("lastName")} value={f.lastName} onChangeText={set("lastName")} autoCapitalize="words" />
        <Field testID="reg-email" label={t("email")} value={f.email} onChangeText={set("email")} keyboardType="email-address" />
        <Field testID="reg-password" label={t("password")} value={f.password} onChangeText={set("password")} secureTextEntry placeholder={t("passwordHint")} error={pwShort ? t("passwordHint") : undefined} />
        {err ? <Banner kind="error" text={err} /> : null}
        <Btn testID="register-btn" title={t("register")} onPress={submit} loading={busy}
          disabled={!f.firstName || !f.lastName || !f.email || f.password.length < 8} />
      </Card>
      <Pressable onPress={() => navigation.goBack()}><Text style={{ color: c.primary, textAlign: "center", fontWeight: "600" }}>{t("haveAccount")}</Text></Pressable>
    </Screen>
  );
}
