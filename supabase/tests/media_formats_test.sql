-- pgTAP tests: storage accepts every photo and video format the app uploads.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select ok((select allowed_mime_types @> array['video/quicktime', 'video/webm', 'video/mp4', 'image/gif', 'image/webp']
             from storage.buckets where id = 'lot-media'), 'lot media takes MOV, WebM, MP4, GIF and WebP');
select ok((select allowed_mime_types @> array['image/gif', 'image/svg+xml', 'image/webp'] from storage.buckets where id = 'auction-branding'),
  'covers take GIF, SVG and WebP');
select is((select file_size_limit from storage.buckets where id = 'auction-branding'), 5242880::bigint, 'covers up to 5 MB (animated GIFs)');
select ok((select allowed_mime_types @> array['image/gif', 'image/webp'] from storage.buckets where id = 'avatars'), 'profile photos take GIF and WebP');

select * from finish();
rollback;
