-- Promo codes: a discount in percent or hryvnias per order, single-use or multi-use (optionally capped).
-- A use counts while the order is paid or still being paid (pending, review), like seats; an unpaid order frees it.
CREATE TABLE promo_codes (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9-]{3,30}$'),
  event_id int REFERENCES events(id) ON DELETE CASCADE,          -- NULL: any event
  kind text NOT NULL CHECK (kind IN ('percent', 'amount')),
  value int NOT NULL CHECK (value > 0),
  max_uses int CHECK (max_uses > 0),                             -- 1: single-use; NULL: unlimited
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_by int REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'percent' OR value <= 100)
);

ALTER TABLE orders
  ADD COLUMN promo_id int REFERENCES promo_codes(id),
  ADD COLUMN subtotal_uah int,           -- before the discount
  ADD COLUMN discount_uah int NOT NULL DEFAULT 0;
CREATE INDEX orders_promo_idx ON orders (promo_id) WHERE promo_id IS NOT NULL;
