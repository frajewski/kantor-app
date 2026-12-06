CREATE TYPE transaction_type AS ENUM ('TOPUP', 'BUY', 'SELL');
CREATE TYPE alert_side AS ENUM ('BID', 'ASK');
CREATE TYPE alert_direction AS ENUM ('ABOVE', 'BELOW');

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         varchar(255) NOT NULL UNIQUE,
  password_hash varchar(60)  NOT NULL,
  first_name    varchar(100) NOT NULL,
  last_name     varchar(100) NOT NULL,
  created_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens(user_id);

CREATE TABLE currencies (
  code      char(3) PRIMARY KEY,
  name      varchar(100) NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE balances (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency_code char(3) NOT NULL REFERENCES currencies(code),
  amount        numeric(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, currency_code)
);

CREATE TABLE transactions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users(id),
  type                transaction_type NOT NULL,
  source_currency     char(3) NOT NULL REFERENCES currencies(code),
  target_currency     char(3) NOT NULL REFERENCES currencies(code),
  source_amount       numeric(18,2) NOT NULL CHECK (source_amount > 0),
  target_amount       numeric(18,2) NOT NULL CHECK (target_amount > 0),
  exchange_rate       numeric(12,6),
  nbp_table_no        varchar(30),
  rate_effective_date date,
  idempotency_key     varchar(64) NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  CHECK ((type = 'TOPUP') = (exchange_rate IS NULL))
);
CREATE INDEX transactions_user_created_idx ON transactions(user_id, created_at DESC);

-- Historia jest niezmienna: blokada UPDATE/DELETE na poziomie bazy.
CREATE FUNCTION transactions_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'transactions are append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER transactions_no_update BEFORE UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION transactions_immutable();

CREATE TABLE exchange_rates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency_code  char(3) NOT NULL REFERENCES currencies(code),
  effective_date date NOT NULL,
  table_no       varchar(30) NOT NULL,
  bid            numeric(12,6) NOT NULL,
  ask            numeric(12,6) NOT NULL,
  fetched_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (currency_code, effective_date)
);

CREATE TABLE rate_alerts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency_code char(3) NOT NULL REFERENCES currencies(code),
  side          alert_side NOT NULL,
  direction     alert_direction NOT NULL,
  threshold     numeric(12,6) NOT NULL CHECK (threshold > 0),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rate_alerts_user_idx ON rate_alerts(user_id);

INSERT INTO currencies (code, name) VALUES
  ('PLN', 'złoty polski'),
  ('USD', 'dolar amerykański'),
  ('AUD', 'dolar australijski'),
  ('CAD', 'dolar kanadyjski'),
  ('EUR', 'euro'),
  ('HUF', 'forint (Węgry)'),
  ('CHF', 'frank szwajcarski'),
  ('GBP', 'funt szterling'),
  ('JPY', 'jen (Japonia)'),
  ('CZK', 'korona czeska'),
  ('DKK', 'korona duńska'),
  ('NOK', 'korona norweska'),
  ('SEK', 'korona szwedzka');
