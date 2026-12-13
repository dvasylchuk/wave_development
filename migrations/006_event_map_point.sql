-- Venue point for the zoomable map on the event page (the picture stays as the first, lightweight view).
ALTER TABLE events ADD COLUMN map_lat double precision CHECK (map_lat BETWEEN -90 AND 90),
                   ADD COLUMN map_lon double precision CHECK (map_lon BETWEEN -180 AND 180);
UPDATE events SET map_lat = 50.46100, map_lon = 30.48212 WHERE slug = 'wave-1812' AND map_lat IS NULL;
