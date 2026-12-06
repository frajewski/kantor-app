# Kantor — system mobilny kantoru wymiany walut

Monorepo: `server/` (Node.js + Express + PostgreSQL), `mobile/` (React Native + Expo), `docs/` (raport, diagramy).
Kursy walut: publiczne API NBP, tabela C (kupno = `ask`, sprzedaż = `bid`).

## Uruchomienie backendu

```bash
docker compose up -d                       # PostgreSQL na :5432
cd server
cp .env.example .env                       # ustaw JWT_SECRET (min. 32 znaki), patrz komentarz w pliku
npm install
npm run migrate                            # opcjonalnie - serwer migruje bazę także przy starcie
npm run dev                                # http://localhost:3000/api/health
```

## Aplikacja mobilna

```bash
cd mobile && npm install && npx expo start     # Expo Go (Android); adres serwera ustaw w aplikacji
npm test                                        # testy arytmetyki kwot
```
Szczegóły (adres serwera na telefonie, APK, demo offline z atrapą NBP `npm run fake-nbp`, scenariusz prezentacji):
`docs/Dokumentacja_uzytkownika_i_uruchomienie.pdf`. Projekt koncepcyjny: `docs/Raport_Czesc1_Projekt_koncepcyjny.pdf`.

## Testy

```bash
docker compose exec db createdb -U kantor kantor_test
npm test        # 34 testy integracyjne na prawdziwym PostgreSQL, API NBP jest atrapą
```
Inny adres bazy testowej: zmienna `TEST_DATABASE_URL`. **Uwaga:** testy czyszczą schemat bazy testowej.

## API (prefiks `/api`)

| Metoda i ścieżka | Opis |
|---|---|
| POST `/auth/register`, `/auth/login`, `/auth/refresh` | rejestracja, logowanie, rotacja refresh tokenu |
| POST `/auth/logout` | unieważnienie refresh tokenu (JWT) |
| GET `/me` | dane użytkownika |
| GET `/rates`, `/rates/:code`, `/rates/:code/history?from=&to=` | kursy bieżące i archiwalne (zakres ≤ 93 dni) |
| GET `/wallet`, POST `/wallet/topup` | portfel, symulowane zasilenie konta |
| POST `/transactions`, GET `/transactions` | kupno/sprzedaż `{type, currency, amount}`, historia |

POST `/wallet/topup` i POST `/transactions` wymagają nagłówka `Idempotency-Key` (8–64 znaki `[A-Za-z0-9_-]`).
Wszystkie endpointy poza `/auth/register|login|refresh` wymagają `Authorization: Bearer <accessToken>`.

## Zasady
- Kurs ustala wyłącznie serwer; do transakcji zapisywane są kurs, numer tabeli NBP i data kursu.
- Zmiana sald i zapis transakcji w jednej transakcji bazodanowej (`SELECT … FOR UPDATE`, `CHECK amount >= 0`, trigger blokujący UPDATE/DELETE historii).
- Sekrety tylko w `.env` (poza repozytorium).
