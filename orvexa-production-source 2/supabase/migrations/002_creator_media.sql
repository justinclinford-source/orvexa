-- Classify short-form videos and create a public bucket for user-published video.
alter table public.posts
  add column if not exists content_format text not null default 'post'
  check (content_format in ('post', 'short', 'reel'));

create index if not exists posts_format_feed_idx
  on public.posts(content_format, created_at desc)
  where deleted_at is null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('orvexa-media', 'orvexa-media', true, 104857600, array['video/mp4', 'video/webm'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "public reads Orvexa media" on storage.objects
  for select using (bucket_id = 'orvexa-media');

create policy "members upload their own Orvexa media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'orvexa-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "members delete their own Orvexa media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'orvexa-media' and (storage.foldername(name))[1] = auth.uid()::text);
