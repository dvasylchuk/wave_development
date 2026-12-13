-- Funnel analytics: a few events per visitor, each with the source that brought them (last touch).
-- Site: page_view, ticket_select, checkout_open. Server: order_created, order_paid, payment_failed.
-- No IP, no contact details: the visitor is a random id from the browser's localStorage.
CREATE TABLE analytics_events (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  event_id int REFERENCES events(id) ON DELETE CASCADE,
  visitor text,
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'direct',  -- instagram | tiktok | telegram | other (poster, Slack…) | utm_source | referrer site | direct
  content text,                           -- creative (utm_content) or the link's address
  campaign text,
  link text,                              -- /go/<slug>, when the visitor came through one
  browser text,
  device text,
  props jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analytics_events_event_idx ON analytics_events (event_id, created_at);
CREATE INDEX analytics_events_visitor_idx ON analytics_events (visitor, id);
