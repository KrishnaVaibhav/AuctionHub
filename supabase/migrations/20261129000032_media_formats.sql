-- Every common photo and video format. Photos are converted to WebP in the
-- browser, so the buckets mostly receive WebP; GIFs stay animated, covers may
-- stay vector (SVG), and videos are stored as uploaded in a format browsers play
-- (MP4, MOV, WebM, Ogg).

update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
                                  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg']
 where id = 'lot-media';

-- Animated GIF covers are stored unconverted: 5 MB.
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml'],
       file_size_limit = 5242880
 where id = 'auction-branding';

-- Animated GIF profile photos: 2 MB.
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
       file_size_limit = 2097152
 where id = 'avatars';
