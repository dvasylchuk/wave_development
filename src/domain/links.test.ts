import { describe, expect, it } from 'vitest';
import { isChannel, pickSlug, shareUrl, slugify } from './links';

describe('креативні посилання', () => {
  it('транслітерує українську назву креативу', () => {
    expect(slugify('Рілс із залом, 14.12')).toBe('rils-iz-zalom-14-12');
    expect(slugify("Щедрий п'ятничний Ґуд-вайб")).toBe('shchedryi-piatnychnyi-gud-vaib');
    expect(slugify('Story: Last Call')).toBe('story-last-call');
  });

  it('обрізає довгу назву по слову', () => {
    const s = slugify('Дуже довга назва креативу для сторіз з ціною третього квитка');
    expect(s.length).toBeLessThanOrEqual(34);
    expect(s).not.toMatch(/-$/);
    expect(s.startsWith('duzhe-dovha-nazva')).toBe(true);
  });

  it('додає префікс каналу й номер, якщо адреса зайнята', () => {
    const taken = new Set(['ig-rils', 'ig-rils-2']);
    expect(pickSlug('instagram', 'Рілс', (s) => taken.has(s))).toBe('ig-rils-3');
    expect(pickSlug('tiktok', 'Рілс', (s) => taken.has(s))).toBe('tt-rils');
    expect(pickSlug('telegram', '!!!', () => false)).toBeNull();
  });

  it('збирає посилання з UTM для соцмереж і без UTM для решти', () => {
    expect(shareUrl('https://wavetickets.store/', { slug: 'tt-rils', channel: 'tiktok', utm_content: 'rils' }, 'wave-1812'))
      .toBe('https://wavetickets.store/go/tt-rils?utm_source=tiktok&utm_campaign=wave-1812&utm_content=rils');
    expect(shareUrl('https://wavetickets.store', { slug: 'ig-bio', channel: 'instagram', utm_content: null }, null))
      .toBe('https://wavetickets.store/go/ig-bio?utm_source=instagram&utm_content=ig-bio');
    expect(shareUrl('https://wavetickets.store', { slug: 'qr-poster', channel: null, utm_content: null }, 'wave-1812'))
      .toBe('https://wavetickets.store/go/qr-poster');
  });

  it('знає лише три канали', () => {
    expect(isChannel('instagram')).toBe(true);
    expect(isChannel('slack')).toBe(false);
    expect(isChannel('toString')).toBe(false);
  });
});
