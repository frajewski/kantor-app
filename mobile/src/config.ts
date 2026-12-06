import { Platform } from "react-native";

/** Domyslny adres API. Mozna go zmienic w aplikacji (ekran logowania / ustawienia) lub zmienna EXPO_PUBLIC_API_URL. */
export const DEFAULT_API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === "android" ? "http://10.0.2.2:3000/api" : "http://localhost:3000/api");
