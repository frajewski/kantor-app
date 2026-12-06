import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/** Tokeny trafiaja do bezpiecznego magazynu systemu (Keystore/Keychain); w przegladarce - localStorage (tylko do podgladu web). */
export const storage = {
  async get(key: string): Promise<string | null> {
    try {
      if (Platform.OS === "web") return globalThis.localStorage?.getItem(key) ?? null;
      return await SecureStore.getItemAsync(key);
    } catch { return null; }
  },
  async set(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === "web") globalThis.localStorage?.setItem(key, value);
      else await SecureStore.setItemAsync(key, value);
    } catch { /* brak dostepu do magazynu - sesja bedzie tylko w pamieci */ }
  },
  async remove(key: string): Promise<void> {
    try {
      if (Platform.OS === "web") globalThis.localStorage?.removeItem(key);
      else await SecureStore.deleteItemAsync(key);
    } catch { /* ignore */ }
  },
};
