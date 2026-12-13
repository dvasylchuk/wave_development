/**
 * Creative links for social channels. The admin picks a channel and describes the creative in plain words;
 * we derive the short address (/go/ig-rils-iz-zalom) and the UTM tags from that text.
 */
export const CHANNELS = {
  instagram: { prefix: 'ig', label: 'Instagram' },
  tiktok: { prefix: 'tt', label: 'TikTok' },
  telegram: { prefix: 'tg', label: 'Telegram' },
} as const;
export type Channel = keyof typeof CHANNELS;
export const isChannel = (v: unknown): v is Channel => typeof v === 'string' && Object.prototype.hasOwnProperty.call(CHANNELS, v);

// Ukrainian national transliteration (2010), plus the few Russian letters people still type.
const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu',
  я: 'ia', ё: 'e', ы: 'y', э: 'e', ъ: '', "'": '', '’': '', 'ʼ': '', '`': '',
};

/** "Рілс із залом, 14.12" → "rils-iz-zalom-14-12". Cut at a dash when it has to be shortened. */
export const slugify = (text: string, max = 34): string => {
  const s = [...text.toLowerCase()].map((ch) => MAP[ch] ?? ch).join('')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const dash = cut.lastIndexOf('-');
  return (dash >= max / 2 ? cut.slice(0, dash) : cut).replace(/-+$/, '');
};

/** First free address: ig-rils, then ig-rils-2, ig-rils-3… */
export const pickSlug = (channel: Channel, name: string, taken: (slug: string) => boolean): string | null => {
  const body = slugify(name);
  if (!body) return null;
  const base = `${CHANNELS[channel].prefix}-${body}`;
  for (let n = 1; n < 100; n++) {
    const s = n === 1 ? base : `${base}-${n}`;
    if (!taken(s)) return s;
  }
  return null;
};

export type LinkRow = { slug: string; channel: string | null; utm_content: string | null };

/** The address to paste under a post. Social links carry UTM tags; posters, Slack and the like stay short. */
export const shareUrl = (origin: string, l: LinkRow, campaign: string | null): string => {
  const base = `${origin.replace(/\/+$/, '')}/go/${l.slug}`;
  if (!isChannel(l.channel)) return base;
  const q = new URLSearchParams({ utm_source: l.channel });
  if (campaign) q.set('utm_campaign', campaign);
  q.set('utm_content', l.utm_content || l.slug);
  return `${base}?${q}`;
};
