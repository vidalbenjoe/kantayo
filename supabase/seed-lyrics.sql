-- Written by src/features/lyrics/samples.test.ts. Do not edit.
insert into public.lyrics_tracks
  (media_source_id, version, granularity, document, source_format, source_text, is_active)
select m.id, 1, 'word', '{"version":1,"granularity":"word","lines":[{"startMs":6000,"endMs":8400,"text":"Isa dalawa tatlo apat","segments":[{"startMs":6000,"endMs":6600,"text":"Isa "},{"startMs":6600,"endMs":7200,"text":"dalawa "},{"startMs":7200,"endMs":7800,"text":"tatlo "},{"startMs":7800,"endMs":8400,"text":"apat"}]},{"startMs":9500,"endMs":11900,"text":"Niño’t niña, kumanta’t sumayaw","segments":[{"startMs":9500,"endMs":10100,"text":"Niño’t "},{"startMs":10100,"endMs":10700,"text":"niña, "},{"startMs":10700,"endMs":11300,"text":"kumanta’t "},{"startMs":11300,"endMs":11900,"text":"sumayaw"}]},{"startMs":13000,"endMs":15400,"text":"Walang uwian hanggang umaga","segments":[{"startMs":13000,"endMs":13600,"text":"Walang "},{"startMs":13600,"endMs":14200,"text":"uwian "},{"startMs":14200,"endMs":14800,"text":"hanggang "},{"startMs":14800,"endMs":15400,"text":"umaga"}]},{"startMs":27000,"endMs":29400,"text":"Lima anim pito walo","segments":[{"startMs":27000,"endMs":27600,"text":"Lima "},{"startMs":27600,"endMs":28200,"text":"anim "},{"startMs":28200,"endMs":28800,"text":"pito "},{"startMs":28800,"endMs":29400,"text":"walo"}]},{"startMs":30500,"endMs":34700,"text":"Tuloy ang kantahan hanggang bukas ng umaga","segments":[{"startMs":30500,"endMs":31100,"text":"Tuloy "},{"startMs":31100,"endMs":31700,"text":"ang "},{"startMs":31700,"endMs":32300,"text":"kantahan "},{"startMs":32300,"endMs":32900,"text":"hanggang "},{"startMs":32900,"endMs":33500,"text":"bukas "},{"startMs":33500,"endMs":34100,"text":"ng "},{"startMs":34100,"endMs":34700,"text":"umaga"}]}]}', 'lrc', '[ti:Walang Uwian Hanggang Umaga]
[ar:Banda Sampol]
[re:Kantayo sample. Words by StrataLabs, not from any real song]
[00:06.00]<00:06.00>Isa <00:06.60>dalawa <00:07.20>tatlo <00:07.80>apat<00:08.40>
[00:09.50]<00:09.50>Niño’t <00:10.10>niña, <00:10.70>kumanta’t <00:11.30>sumayaw<00:11.90>
[00:13.00]<00:13.00>Walang <00:13.60>uwian <00:14.20>hanggang <00:14.80>umaga<00:15.40>
[00:27.00]<00:27.00>Lima <00:27.60>anim <00:28.20>pito <00:28.80>walo<00:29.40>
[00:30.50]<00:30.50>Tuloy <00:31.10>ang <00:31.70>kantahan <00:32.30>hanggang <00:32.90>bukas <00:33.50>ng <00:34.10>umaga<00:34.70>
', true
from public.media_sources m join public.songs s on s.id = m.song_id where s.title = 'Walang Uwian Hanggang Umaga';

insert into public.lyrics_tracks
  (media_source_id, version, granularity, document, source_format, source_text, is_active)
select m.id, 1, 'line', '{"version":1,"granularity":"line","lines":[{"startMs":3000,"endMs":6000,"text":"Yakapin ang umaga"},{"startMs":6000,"endMs":9500,"text":"Dahan-dahan lang ang gising"},{"startMs":9500,"endMs":13000,"text":"Kape muna bago ang lahat"},{"startMs":13000,"endMs":18000,"text":"At ang araw ay kakanta ng isang napakahabang awit para sa ating dalawa"},{"startMs":18000,"endMs":21000,"text":"Yakapin ang umaga"}]}', 'lrc', '[ti:Yakapin ang Umaga]
[ar:Aling Halimbawa]
[re:Kantayo sample. Words by StrataLabs, not from any real song]
[00:03.00]Yakapin ang umaga
[00:06.00]Dahan-dahan lang ang gising
[00:09.50]Kape muna bago ang lahat
[00:13.00]At ang araw ay kakanta ng isang napakahabang awit para sa ating dalawa
[00:18.00]Yakapin ang umaga
[00:21.00]
', true
from public.media_sources m join public.songs s on s.id = m.song_id where s.title = 'Yakapin ang Umaga';

insert into public.lyrics_tracks
  (media_source_id, version, granularity, document, source_format, source_text, is_active)
select m.id, 1, 'syllable', '{"version":1,"language":"fil","granularity":"syllable","lines":[{"startMs":4000,"endMs":5950,"text":"Yugyog sa sala","segments":[{"startMs":4000,"endMs":4300,"text":"Yug"},{"startMs":4300,"endMs":4750,"text":"yog "},{"startMs":4750,"endMs":5200,"text":"sa "},{"startMs":5200,"endMs":5500,"text":"sa"},{"startMs":5500,"endMs":5950,"text":"la"}]},{"startMs":7000,"endMs":10750,"text":"Talon sa tarabiya ng lahat","segments":[{"startMs":7000,"endMs":7300,"text":"Ta"},{"startMs":7300,"endMs":7750,"text":"lon "},{"startMs":7750,"endMs":8200,"text":"sa "},{"startMs":8200,"endMs":8500,"text":"ta"},{"startMs":8500,"endMs":8800,"text":"ra"},{"startMs":8800,"endMs":9100,"text":"bi"},{"startMs":9100,"endMs":9550,"text":"ya "},{"startMs":9550,"endMs":10000,"text":"ng "},{"startMs":10000,"endMs":10300,"text":"la"},{"startMs":10300,"endMs":10750,"text":"hat"}]},{"startMs":11000,"endMs":12950,"text":"Yugyog sa sala","segments":[{"startMs":11000,"endMs":11300,"text":"Yug"},{"startMs":11300,"endMs":11750,"text":"yog "},{"startMs":11750,"endMs":12200,"text":"sa "},{"startMs":12200,"endMs":12500,"text":"sa"},{"startMs":12500,"endMs":12950,"text":"la"}]},{"startMs":14000,"endMs":15950,"text":"Isa pang kanta","segments":[{"startMs":14000,"endMs":14300,"text":"I"},{"startMs":14300,"endMs":14750,"text":"sa "},{"startMs":14750,"endMs":15200,"text":"pang "},{"startMs":15200,"endMs":15500,"text":"ka"},{"startMs":15500,"endMs":15950,"text":"nta"}]}]}', 'json', '{"version":1,"language":"fil","granularity":"syllable","lines":[
{"startMs":4000,"endMs":5950,"text":"Yugyog sa sala","segments":[{"startMs":4000,"endMs":4300,"text":"Yug"},{"startMs":4300,"endMs":4750,"text":"yog "},{"startMs":4750,"endMs":5200,"text":"sa "},{"startMs":5200,"endMs":5500,"text":"sa"},{"startMs":5500,"endMs":5950,"text":"la"}]},
{"startMs":7000,"endMs":10750,"text":"Talon sa tarabiya ng lahat","segments":[{"startMs":7000,"endMs":7300,"text":"Ta"},{"startMs":7300,"endMs":7750,"text":"lon "},{"startMs":7750,"endMs":8200,"text":"sa "},{"startMs":8200,"endMs":8500,"text":"ta"},{"startMs":8500,"endMs":8800,"text":"ra"},{"startMs":8800,"endMs":9100,"text":"bi"},{"startMs":9100,"endMs":9550,"text":"ya "},{"startMs":9550,"endMs":10000,"text":"ng "},{"startMs":10000,"endMs":10300,"text":"la"},{"startMs":10300,"endMs":10750,"text":"hat"}]},
{"startMs":11000,"endMs":12950,"text":"Yugyog sa sala","segments":[{"startMs":11000,"endMs":11300,"text":"Yug"},{"startMs":11300,"endMs":11750,"text":"yog "},{"startMs":11750,"endMs":12200,"text":"sa "},{"startMs":12200,"endMs":12500,"text":"sa"},{"startMs":12500,"endMs":12950,"text":"la"}]},
{"startMs":14000,"endMs":15950,"text":"Isa pang kanta","segments":[{"startMs":14000,"endMs":14300,"text":"I"},{"startMs":14300,"endMs":14750,"text":"sa "},{"startMs":14750,"endMs":15200,"text":"pang "},{"startMs":15200,"endMs":15500,"text":"ka"},{"startMs":15500,"endMs":15950,"text":"nta"}]}
]}
', true
from public.media_sources m join public.songs s on s.id = m.song_id where s.title = 'Yugyog sa Sala';
