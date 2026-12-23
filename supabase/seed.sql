-- Local sample data. Every title and artist here is invented, and nothing has any
-- media behind it. Never add commercial songs or lyrics.

insert into public.genres (slug, name, sort_order) values
  ('opm-pop', 'OPM Pop', 1),
  ('opm-ballad', 'OPM Ballad', 2),
  ('opm-rock', 'OPM Rock', 3),
  ('pop', 'Pop', 4),
  ('ballad', 'Ballad', 5),
  ('rock', 'Rock', 6),
  ('hip-hop', 'Hip-hop', 7),
  ('folk', 'Folk', 8),
  ('novelty', 'Novelty', 9),
  ('christmas', 'Christmas', 10);

with sample_rights as (
  insert into public.rights_records (licensor, basis, reference, covers, valid_from)
  values ('StrataLabs Technologies', 'owned', 'Invented sample data without recordings', '{all}', '2026-01-01')
  returning id
), added as (
  insert into public.songs (title, artist, language, genre_id, release_year, status)
  select v.title, v.artist, v.language, g.id, v.year, 'published'
  from (values
    ('Ulan sa Bubong', 'Ang mga Halimbawa', 'fil', 'opm-ballad', 2019),
    ('Kape at Pandesal', 'Ang mga Halimbawa', 'fil', 'opm-pop', 2021),
    ('Tala ng Barangay', 'Luntiang Jeepney', 'fil', 'opm-rock', 2018),
    ('Huling Biyahe Pa-Norte', 'Luntiang Jeepney', 'fil', 'opm-rock', 2016),
    ('Sampaguita sa Gabi', 'Aling Halimbawa', 'fil', 'opm-ballad', 1998),
    ('Sayaw sa Plasa', 'Banda Sampol', 'fil', 'novelty', 2005),
    ('Tsinelas Blues', 'Banda Sampol', 'fil', 'novelty', 2007),
    ('Pangako ng Parola', 'Marikit Demo', 'fil', 'opm-ballad', 2012),
    ('Hanggang sa Huling Tren', 'Marikit Demo', 'fil', 'opm-ballad', 2014),
    ('Niño ng Dagat', 'Marikit Demo', 'fil', 'folk', 2011),
    ('Saranggola Mo', 'Trio Pansubok', 'fil', 'folk', 1989),
    ('Bangka sa Ilog', 'Trio Pansubok', 'fil', 'folk', 1987),
    ('Simbang Gabi Muli', 'Koro Halimbawa', 'fil', 'christmas', 2001),
    ('Parol sa Bintana', 'Koro Halimbawa', 'fil', 'christmas', 2003),
    ('Pasko sa Terminal', 'Banda Sampol', 'fil', 'christmas', 2009),
    ('Isang Tawag Lang', 'Rica Modelo', 'fil', 'opm-pop', 2020),
    ('Selfie Tayo', 'Rica Modelo', 'fil', 'opm-pop', 2017),
    ('Alon at Buhangin', 'Rica Modelo', 'fil', 'opm-pop', 2022),
    ('Kwarto Bente', 'Luntiang Jeepney', 'fil', 'opm-rock', 2020),
    ('Lakad Matatag Ngayon', 'Ang mga Halimbawa', 'fil', 'opm-rock', 2023),
    ('Dalan sa Balay', 'Bisaya Sampler', 'ceb', 'folk', 2013),
    ('Gugma sa Pantalan', 'Bisaya Sampler', 'ceb', 'opm-ballad', 2015),
    ('Sinulog Karon', 'Bisaya Sampler', 'ceb', 'novelty', 2010),
    ('Uwan sa Buntag', 'Dodong Demo', 'ceb', 'opm-pop', 2018),
    ('Bitoon Ko', 'Dodong Demo', 'ceb', 'opm-ballad', 2019),
    ('Paper Lantern Road', 'The Placeholders', 'en', 'pop', 2015),
    ('Seven Thousand Islands', 'The Placeholders', 'en', 'pop', 2018),
    ('Last Jeep Home', 'The Placeholders', 'en', 'rock', 2013),
    ('Karaoke Until Sunrise', 'Midnight Samples', 'en', 'pop', 2021),
    ('One More Song, Please', 'Midnight Samples', 'en', 'pop', 2022),
    ('Don''t Skip My Turn', 'Midnight Samples', 'en', 'novelty', 2020),
    ('Typhoon Heart', 'Ava Example', 'en', 'rock', 2016),
    ('Letters from Iloilo', 'Ava Example', 'en', 'ballad', 2014),
    ('Mango Season', 'Ava Example', 'en', 'pop', 2019),
    ('Room 1521', 'The Test Pressings', 'en', 'rock', 1994),
    ('Static on the Radio', 'The Test Pressings', 'en', 'rock', 1996),
    ('Slow Dance in the Sala', 'Lola''s Records', 'en', 'ballad', 1978),
    ('Harana for Two', 'Lola''s Records', 'en', 'ballad', 1974),
    ('Weekend sa Bagwis', 'Tropang Demo', 'fil', 'hip-hop', 2021),
    ('Mic Check Barkada', 'Tropang Demo', 'fil', 'hip-hop', 2023)
  ) as v (title, artist, language, genre, year)
  join public.genres g on g.slug = v.genre
  returning id, title
)
insert into public.media_sources (song_id, mode, duration_ms, rights_record_id, status)
select added.id, 'native', 180000 + (abs(hashtext(added.title)) % 120) * 1000, sample_rights.id, 'ready'
from added, sample_rights;
