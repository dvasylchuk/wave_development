-- Wave: events, ticket types (waves), orders, tickets, tracking links and clicks, staff accounts.

CREATE TABLE brands (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL
);

CREATE TABLE events (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{2,60}$'),
  brand_id int NOT NULL REFERENCES brands(id),
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  venue text NOT NULL,
  address text NOT NULL,
  map_url text,
  description text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  poster_url text,
  -- draft: visible only by direct link with ?preview; published: on sale; closed: page stays, sales stop.
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed')),
  provider text NOT NULL DEFAULT 'monobank' CHECK (provider IN ('monobank', 'fake')),
  -- Optional cap on tickets in one order (null = no cap).
  order_limit int CHECK (order_limit IS NULL OR order_limit > 0),
  -- Venue capacity in people (all ticket types together, a trio counts as 3). Null = only per-type limits.
  capacity int CHECK (capacity IS NULL OR capacity > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A ticket type is either one wave in the price ladder (kind = 'wave': only the first wave with seats left is on sale)
-- or a standalone type sold alongside the current wave (kind = 'extra', e.g. "Квиток на трьох").
CREATE TABLE ticket_types (
  id serial PRIMARY KEY,
  event_id int NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('wave', 'extra')),
  name text NOT NULL,
  info text NOT NULL DEFAULT '',
  sort int NOT NULL DEFAULT 0,
  total int NOT NULL CHECK (total >= 0),
  -- Entries per ticket: 3 for "Квиток на трьох" (one order line = 3 QR codes).
  people int NOT NULL DEFAULT 1 CHECK (people BETWEEN 1 AND 10),
  -- Pricing: fixed price; or a date plan [{"from":"2026-12-14","price":701}] (Kyiv dates); or
  -- 'wave_multiple': price = current wave price × multiplier + plus.
  price_mode text NOT NULL DEFAULT 'fixed' CHECK (price_mode IN ('fixed', 'plan', 'wave_multiple')),
  price_uah int NOT NULL CHECK (price_uah >= 0),
  price_plan jsonb NOT NULL DEFAULT '[]',
  multiplier int NOT NULL DEFAULT 2,
  plus_uah int NOT NULL DEFAULT 1,
  sales_from timestamptz,
  sales_until timestamptz,
  hidden boolean NOT NULL DEFAULT false
);
CREATE INDEX ticket_types_event_idx ON ticket_types (event_id, sort);

-- Short tracking links: /go/<slug>. Each click is logged and the source travels with the buyer to the order.
CREATE TABLE links (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{1,40}$'),
  name text NOT NULL,
  event_id int REFERENCES events(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE clicks (
  id bigserial PRIMARY KEY,
  link_id int NOT NULL REFERENCES links(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  visitor text,
  browser text,           -- instagram | telegram | facebook | tiktok | safari | chrome | other
  device text,            -- mobile | desktop
  referrer text,          -- host only
  params jsonb NOT NULL DEFAULT '{}'  -- utm_*, and whether fbclid / ttclid / gclid were present
);
CREATE INDEX clicks_link_idx ON clicks (link_id, created_at);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,            -- short public order number, e.g. 7Q2K9F
  token text NOT NULL UNIQUE,           -- secret for the ticket page /t/<token>
  event_id int NOT NULL REFERENCES events(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'refunded', 'review')),
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  total_uah int NOT NULL,
  provider text NOT NULL,
  invoice_id text UNIQUE,
  page_url text,
  hold_until timestamptz NOT NULL,
  paid_at timestamptz,
  refunded_at timestamptz,
  synced_at timestamptz,                -- last status check with the provider
  source_last text,                     -- link slug, last click before the order
  source_first text,                    -- link slug, first click of this browser
  click_id bigint,
  heard text,                           -- "Звідки дізнався?" (optional)
  visitor text,
  browser text,
  device text,
  mail_sent_at timestamptz,
  mail_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_event_idx ON orders (event_id, status, created_at);
CREATE INDEX orders_email_idx ON orders (lower(email));

CREATE TABLE order_items (
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  ticket_type_id int NOT NULL REFERENCES ticket_types(id),
  qty int NOT NULL CHECK (qty > 0),
  unit_price_uah int NOT NULL,
  PRIMARY KEY (order_id, ticket_type_id)
);

CREATE TABLE tickets (
  id bigserial PRIMARY KEY,
  code text NOT NULL UNIQUE,            -- unguessable, encoded in the QR
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_id int NOT NULL REFERENCES events(id),
  ticket_type_id int NOT NULL REFERENCES ticket_types(id),
  seq int NOT NULL,                     -- 1..n within the order
  of_group int NOT NULL DEFAULT 1,      -- 3 for a ticket that is one of a trio
  void boolean NOT NULL DEFAULT false,  -- refunded
  checked_in_at timestamptz,
  checked_in_by text
);
CREATE INDEX tickets_event_idx ON tickets (event_id);

CREATE TABLE users (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'scanner')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Every scan at the door, accepted or not (who, when, from which device).
CREATE TABLE scans (
  id bigserial PRIMARY KEY,
  event_id int NOT NULL REFERENCES events(id),
  code text NOT NULL,
  result text NOT NULL,                 -- ok | already | not_found | void | wrong_event
  device text,
  by_user int REFERENCES users(id) ON DELETE SET NULL,
  at timestamptz NOT NULL DEFAULT now()
);

-- Webhook log for debugging payments (no card data is ever received).
CREATE TABLE payment_events (
  id bigserial PRIMARY KEY,
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  invoice_id text,
  status text,
  verified boolean NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
