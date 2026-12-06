import { ApiError } from "./api";
import { useI18n } from "./i18n";

/** Zamienia wyjatek na komunikat w jezyku uzytkownika (po kodzie bledu z serwera). */
export function useErrorText() {
  const { t } = useI18n();
  return (e: unknown): string => {
    if (e instanceof ApiError) {
      const msg = t(`err.${e.code}`);
      return msg === `err.${e.code}` ? e.message : msg;
    }
    return t("err.INTERNAL");
  };
}
