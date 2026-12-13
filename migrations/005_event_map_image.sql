-- A picture of the map with the venue marked, shown on the event page and in the tickets email (clicks open the map).
ALTER TABLE events ADD COLUMN map_image text;
UPDATE events SET map_image = '/img/venue-mala-opera.jpg' WHERE slug = 'wave-1812' AND map_image IS NULL;
