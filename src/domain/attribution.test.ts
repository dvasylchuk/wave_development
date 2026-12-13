import { describe, expect, it } from 'vitest';
import { isBot, resolveSource } from './attribution';

const HOST = 'wavetickets.store';

describe('джерело відвідування', () => {
  it('креатив із адмінки: канал і креатив з посилання', () => {
    expect(resolveSource({ link: 'ig-rils', utm_source: 'instagram', utm_content: 'rils', utm_campaign: 'wave-1812' },
      { slug: 'ig-rils', channel: 'instagram', utm_content: 'rils' }, HOST))
      .toEqual({ source: 'instagram', content: 'rils', campaign: 'wave-1812', link: 'ig-rils' });
  });

  it('постер чи Slack: «інше» з адресою посилання', () => {
    expect(resolveSource({ link: 'qr-poster' }, { slug: 'qr-poster', channel: null, utm_content: null }, HOST))
      .toEqual({ source: 'other', content: 'qr-poster', campaign: null, link: 'qr-poster' });
  });

  it('UTM без нашого посилання (реклама з власними мітками)', () => {
    expect(resolveSource({ utm_source: 'Instagram', utm_content: 'Сторіз 14.12' }, null, HOST))
      .toEqual({ source: 'instagram', content: 'сторіз-14.12', campaign: null, link: null });
  });

  it('сайт-реферер: соцмережа або просто сайт', () => {
    expect(resolveSource({ ref: 'l.instagram.com' }, null, HOST).source).toBe('instagram');
    expect(resolveSource({ ref: 't.me' }, null, HOST).source).toBe('telegram');
    expect(resolveSource({ ref: 'kse.ua' }, null, HOST)).toEqual({ source: 'referral', content: 'kse.ua', campaign: null, link: null });
  });

  it('власний сайт і порожнє — напряму', () => {
    expect(resolveSource({ ref: HOST }, null, HOST).source).toBe('direct');
    expect(resolveSource(null, null, HOST).source).toBe('direct');
  });

  it('прев\'ю посилань не рахуються як люди', () => {
    expect(isBot('TelegramBot (like TwitterBot)')).toBe(true);
    expect(isBot('facebookexternalhit/1.1')).toBe(true);
    expect(isBot('Slackbot-LinkExpanding 1.0')).toBe(true);
    expect(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Instagram 350.0')).toBe(false);
    expect(isBot(undefined)).toBe(true);
  });
});
