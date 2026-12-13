-- What monobank tells about the payment, for support. The card number only as the bank masks it
-- (first 6 and last 4 digits, e.g. 444403******1902), never in full. payment_info keeps the bank's whole answer
-- about the payment (approval code, RRN, transaction id, terminal, fee, bank, country, failure reason, dates).
ALTER TABLE orders
  ADD COLUMN card_mask text,
  ADD COLUMN card_last4 text CHECK (card_last4 ~ '^[0-9]{4}$'),
  ADD COLUMN card_system text,
  ADD COLUMN pay_method text,
  ADD COLUMN card_bank text,
  ADD COLUMN card_country text,
  ADD COLUMN fail_reason text,
  ADD COLUMN payment_info jsonb;
