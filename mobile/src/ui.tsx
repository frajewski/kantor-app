import React from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { c } from "./theme";

export function Screen({ children, onRefresh, refreshing = false, contentStyle }: {
  children: React.ReactNode; onRefresh?: () => void; refreshing?: boolean; contentStyle?: ViewStyle;
}) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[{ padding: 16, gap: 12 }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}>
      {children}
    </ScrollView>
  );
}

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[s.card, style]}>{children}</View>
);

export const H = ({ children }: { children: React.ReactNode }) => <Text style={s.h}>{children}</Text>;
export const Muted = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text style={[s.muted, style]}>{children}</Text>;

export function Btn({ title, onPress, variant = "primary", loading = false, disabled = false, testID }: {
  title: string; onPress: () => void; variant?: "primary" | "buy" | "sell" | "ghost"; loading?: boolean; disabled?: boolean; testID?: string;
}) {
  const bg = variant === "buy" ? c.buy : variant === "sell" ? c.sell : variant === "ghost" ? "transparent" : c.primary;
  const off = disabled || loading;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={off} accessibilityRole="button"
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        variant === "ghost" && { borderWidth: 1, borderColor: c.primary }]}>
      {loading ? <ActivityIndicator color={variant === "ghost" ? c.primary : "#fff"} /> :
        <Text style={[s.btnText, variant === "ghost" && { color: c.primary }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, error, ...p }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9AA3B5" autoCapitalize="none" {...p} style={[s.input, error ? { borderColor: c.sell } : null]} />
      {error ? <Text style={{ color: c.sell, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} style={[s.chip, selected && { backgroundColor: c.primary, borderColor: c.primary }]}>
      <Text style={{ color: selected ? "#fff" : c.text, fontWeight: "600", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export const Banner = ({ text, kind = "warn" }: { text: string; kind?: "warn" | "error" | "ok" }) => (
  <View style={{ padding: 12, borderRadius: 10, backgroundColor: kind === "error" ? c.errBg : kind === "ok" ? c.okBg : c.warnBg }}>
    <Text style={{ color: kind === "error" ? c.errText : kind === "ok" ? c.buy : c.warnText }}>{text}</Text>
  </View>
);

export const Loading = () => <ActivityIndicator style={{ marginTop: 40 }} color={c.primary} />;

const s = StyleSheet.create({
  card: { backgroundColor: c.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.border, gap: 8 },
  h: { fontSize: 17, fontWeight: "700", color: c.text },
  muted: { color: c.muted, fontSize: 13 },
  btn: { paddingVertical: 13, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 48 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  label: { fontSize: 13, color: c.muted, fontWeight: "600" },
  input: { borderWidth: 1, borderColor: c.border, backgroundColor: "#fff", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: c.text },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: "#fff" },
});
