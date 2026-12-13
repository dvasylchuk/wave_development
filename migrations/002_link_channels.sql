-- Creative links for Instagram, TikTok and Telegram: the channel becomes utm_source, the creative becomes utm_content.
-- Other links (posters, Slack, email) keep channel NULL and stay as they are.
ALTER TABLE links
  ADD COLUMN channel text CHECK (channel IN ('instagram', 'tiktok', 'telegram')),
  ADD COLUMN utm_content text;

-- Existing social links already follow the ig- / tg- / tt- naming.
UPDATE links SET channel = CASE substring(slug from 1 for 3) WHEN 'ig-' THEN 'instagram' WHEN 'tt-' THEN 'tiktok' WHEN 'tg-' THEN 'telegram' END,
                 utm_content = substring(slug from 4)
 WHERE substring(slug from 1 for 3) IN ('ig-', 'tt-', 'tg-');
