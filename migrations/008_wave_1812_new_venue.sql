-- Wave 18.12 moves from Мала опера (Дегтярівська, 5) to вул. Михайла Омеляновича-Павленка, 4/6 (Печерськ, м. Арсенальна).
-- Only while the event still has the old place, so edits made in the admin afterwards are kept.
UPDATE events SET
  venue = 'вул. Михайла Омеляновича-Павленка, 4/6',
  address = 'Київ, Печерськ, м. Арсенальна',
  map_url = 'https://www.google.com/maps/search/?api=1&query=50.439493,30.547957',
  map_image = '/img/venue-pavlenka-4-6.jpg',
  map_lat = 50.439493,
  map_lon = 30.547957,
  description = replace(description, ' в історичній залі Малої опери', '')
WHERE slug = 'wave-1812' AND venue = 'Мала опера';
