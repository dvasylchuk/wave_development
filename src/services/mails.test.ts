import { describe, expect, it } from 'vitest';

process.env.DATABASE_URL ??= 'postgres://x@localhost/x';
process.env.JWT_SECRET ??= 'test-secret-0123456789';
process.env.PUBLIC_URL = 'https://wavetickets.store';
process.env.SELLER_NAME = 'ФОП Тестовий Продавець';

describe('лист з квитками', async () => {
  const { ticketsMail, calendarUrl } = await import('./mails');
  const order = {
    id: 'o1', code: '7Q2K9F', token: 'tok_abcdefghijklmnopqrstuv', status: 'paid', name: 'Олена Коваль', email: 'o@test.ua', total_uah: 601,
    event: { slug: 'wave-1812', title: 'Wave 18.12', starts_at: new Date('2026-12-18T16:00:00Z'), venue: 'вул. Михайла Омеляновича-Павленка, 4/6', address: 'Київ, Печерськ, м. Арсенальна',
      map_url: null, map_image: '/img/venue-pavlenka-4-6.jpg', poster_url: '/img/poster.webp', notes: 'Алкоголь на барі тільки 18+.' },
    tickets: ['AAAAAAAAAAAAAA', 'BBBBBBBBBBBBBB', 'CCCCCCCCCCCCCC'].map((code, i) => ({ code, seq: i + 1, of_group: 3, type: 'Квиток на трьох', void: false, checked_in: false })),
  };

  it('кожен вхід — окремий QR, дата й час за Києвом, тема з датою', () => {
    const m = ticketsMail(order);
    expect(m.subject).toBe('Квиток: Wave 18.12, 18 грудня о 18:00');
    for (const c of ['AAAAAAAAAAAAAA', 'BBBBBBBBBBBBBB', 'CCCCCCCCCCCCCC']) expect(m.html).toContain(`https://wavetickets.store/qr/${c}.png`);
    expect(m.html).toContain('1 з 3');
    expect(m.html).toContain('Омеляновича-Павленка, 4/6');
    expect(m.html).toContain('https://wavetickets.store/img/poster.jpg');
    expect(m.html).toContain('https://wavetickets.store/t/tok_abcdefghijklmnopqrstuv');
    expect(m.text).toContain('18 грудня, 18:00');
    expect(m.html).not.toContain('Алкоголь');
    expect(m.html).not.toContain('ФОП');
    expect(m.html).toContain('https://wavetickets.store/img/venue-pavlenka-4-6.jpg');
    expect(m.text).not.toContain('ФОП');
  });

  it('повернений квиток у лист не потрапляє', () => {
    const m = ticketsMail({ ...order, tickets: order.tickets.map((t, i) => ({ ...t, void: i === 2 })) });
    expect(m.html).not.toContain('CCCCCCCCCCCCCC');
    expect(m.html).toContain('1 з 2');
  });

  it('посилання в календар: 5 годин від початку, місце', () => {
    const u = new URL(calendarUrl(order.event, 'https://wavetickets.store/t/x'));
    expect(u.searchParams.get('dates')).toBe('20261218T160000Z/20261218T210000Z');
    expect(u.searchParams.get('location')).toBe('вул. Михайла Омеляновича-Павленка, 4/6, Київ, Печерськ, м. Арсенальна');
  });

  it('імена людей екрануються', () => {
    expect(ticketsMail({ ...order, name: '<script>x</script>' }).html).not.toContain('<script>x');
  });
});
