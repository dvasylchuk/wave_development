/** Which browser a visitor is in, from the user agent (we keep the label, not the user agent itself). */
export const browserOf = (ua: string | undefined): string => {
  const s = ua ?? '';
  if (/Instagram/i.test(s)) return 'instagram';
  if (/Telegram|TelegramBot/i.test(s)) return 'telegram';
  if (/FBAN|FBAV|FB_IAB/i.test(s)) return 'facebook';
  if (/musical_ly|TikTok|Bytedance/i.test(s)) return 'tiktok';
  if (/Edg\//.test(s)) return 'edge';
  if (/SamsungBrowser/.test(s)) return 'samsung';
  if (/Firefox|FxiOS/.test(s)) return 'firefox';
  if (/Chrome|CriOS/.test(s)) return 'chrome';
  if (/Safari/.test(s)) return 'safari';
  return 'other';
};
export const deviceOf = (ua: string | undefined): 'mobile' | 'desktop' => (/Mobi|Android|iPhone|iPad/i.test(ua ?? '') ? 'mobile' : 'desktop');
export const refHost = (ref: string | undefined): string | null => {
  if (!ref) return null;
  try { return new URL(ref).host.slice(0, 100); } catch { return null; }
};
