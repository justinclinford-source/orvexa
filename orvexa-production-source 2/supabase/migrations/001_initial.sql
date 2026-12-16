-- Orvexa public-beta foundation. Apply to a fresh Supabase project.
create extension if not exists pgcrypto;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text not null default '', bio text not null default '', avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.admin_users (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table public.account_restrictions (user_id uuid primary key references auth.users(id) on delete cascade, status text not null check(status in ('suspended','removed')), reason text not null, expires_at timestamptz, created_by uuid references auth.users(id), created_at timestamptz not null default now());
create or replace function public.is_orvexa_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.admin_users where user_id=auth.uid()) $$;
create or replace function public.account_is_active(check_user uuid) returns boolean language sql stable security definer set search_path=public as $$ select not exists(select 1 from public.account_restrictions where user_id=check_user and status in ('suspended','removed') and (expires_at is null or expires_at > now())) $$;
revoke all on function public.account_is_active(uuid) from public, anon, authenticated;
create or replace function public.is_active_orvexa_user() returns boolean language sql stable security definer set search_path=public as $$ select auth.uid() is not null and public.account_is_active(auth.uid()) $$;
revoke all on function public.is_orvexa_admin() from public; grant execute on function public.is_orvexa_admin() to authenticated, anon;
revoke all on function public.is_active_orvexa_user() from public; grant execute on function public.is_active_orvexa_user() to authenticated, anon;
create or replace function public.create_profile_for_new_user() returns trigger language plpgsql security definer set search_path=public as $$ declare base_name text; begin base_name := coalesce(nullif(new.raw_user_meta_data->>'username',''), 'member_'||substr(replace(new.id::text,'-',''),1,10)); insert into public.profiles(id,username,display_name) values(new.id,base_name,coalesce(new.raw_user_meta_data->>'display_name','')); return new; exception when unique_violation then insert into public.profiles(id,username,display_name) values(new.id,'member_'||substr(replace(new.id::text,'-',''),1,12),coalesce(new.raw_user_meta_data->>'display_name','')); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.create_profile_for_new_user();
create table public.posts (id uuid primary key default gen_random_uuid(), author_id uuid not null references public.profiles(id) on delete cascade, body text not null check (char_length(body) between 1 and 5000), visibility text not null default 'public' check (visibility in ('public','followers')), media_path text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);
create index posts_feed_idx on public.posts(created_at desc) where deleted_at is null;
create table public.follows (follower_id uuid not null references public.profiles(id) on delete cascade, following_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key(follower_id,following_id), check(follower_id<>following_id));
create table public.post_likes (user_id uuid not null references public.profiles(id) on delete cascade, post_id uuid not null references public.posts(id) on delete cascade, created_at timestamptz not null default now(), primary key(user_id,post_id));
create table public.comments (id uuid primary key default gen_random_uuid(), post_id uuid not null references public.posts(id) on delete cascade, author_id uuid not null references public.profiles(id) on delete cascade, body text not null check(char_length(body) between 1 and 2000), created_at timestamptz not null default now(), deleted_at timestamptz);
create table public.communities (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id), name text not null check(char_length(name) between 2 and 80), description text not null default '', created_at timestamptz not null default now());
create table public.community_members (community_id uuid not null references public.communities(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, role text not null default 'member' check(role in ('member','moderator','owner')), created_at timestamptz not null default now(), primary key(community_id,user_id));
create table public.conversations (id uuid primary key default gen_random_uuid(), created_by uuid not null references public.profiles(id), is_group boolean not null default false, created_at timestamptz not null default now());
create table public.conversation_members (conversation_id uuid not null references public.conversations(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, joined_at timestamptz not null default now(), primary key(conversation_id,user_id));
create table public.messages (id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade, sender_id uuid not null references public.profiles(id), body text not null check(char_length(body) between 1 and 10000), created_at timestamptz not null default now(), edited_at timestamptz, deleted_at timestamptz);
create index messages_conversation_idx on public.messages(conversation_id,created_at desc);
create table public.market_listings (id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.profiles(id), title text not null check(char_length(title) between 2 and 120), description text not null default '', price_kes bigint not null check(price_kes>=0), status text not null default 'draft' check(status in ('draft','active','paused','removed')), created_at timestamptz not null default now());
create table public.market_orders (id uuid primary key default gen_random_uuid(), listing_id uuid not null references public.market_listings(id), buyer_id uuid not null references public.profiles(id), seller_id uuid not null references public.profiles(id), amount_kes bigint not null check(amount_kes>0), status text not null default 'pending' check(status in ('pending','paid','cancelled','refunded')), created_at timestamptz not null default now());
create table public.payment_transactions (id uuid primary key default gen_random_uuid(), order_id uuid not null references public.market_orders(id), user_id uuid not null references public.profiles(id), amount_kes bigint not null check(amount_kes>0), provider text not null default 'mpesa', status text not null default 'initiated' check(status in ('initiated','pending','succeeded','failed','reversed')), checkout_request_id text unique, provider_receipt text unique, idempotency_key uuid not null unique default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index payment_transactions_user_idx on public.payment_transactions(user_id,created_at desc);
create table public.safety_reports (id uuid primary key default gen_random_uuid(), reporter_id uuid not null references public.profiles(id), target_user_id uuid references public.profiles(id), target_post_id uuid references public.posts(id), category text not null, details text not null default '', status text not null default 'open' check(status in ('open','reviewing','resolved','appealed')), created_at timestamptz not null default now());

-- Use a SECURITY DEFINER membership predicate to avoid recursive RLS on private chats.
create or replace function public.is_conversation_member(check_conversation uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.conversation_members where conversation_id=check_conversation and user_id=auth.uid()) $$;
revoke all on function public.is_conversation_member(uuid) from public; grant execute on function public.is_conversation_member(uuid) to authenticated, anon;
create or replace function public.create_direct_conversation(other_user uuid) returns uuid language plpgsql security definer set search_path=public as $$ declare new_id uuid; current_user_id uuid := auth.uid(); begin if current_user_id is null or not public.account_is_active(current_user_id) then raise exception 'Authentication required'; end if; if other_user is null or other_user=current_user_id or not public.account_is_active(other_user) then raise exception 'Invalid recipient'; end if; insert into public.conversations(created_by,is_group) values(current_user_id,false) returning id into new_id; insert into public.conversation_members(conversation_id,user_id) values(new_id,current_user_id),(new_id,other_user); return new_id; end $$;
revoke all on function public.create_direct_conversation(uuid) from public, anon; grant execute on function public.create_direct_conversation(uuid) to authenticated;

alter table public.profiles enable row level security; alter table public.admin_users enable row level security; alter table public.account_restrictions enable row level security;
alter table public.posts enable row level security; alter table public.follows enable row level security; alter table public.post_likes enable row level security; alter table public.comments enable row level security; alter table public.communities enable row level security; alter table public.community_members enable row level security; alter table public.conversations enable row level security; alter table public.conversation_members enable row level security; alter table public.messages enable row level security; alter table public.market_listings enable row level security; alter table public.market_orders enable row level security; alter table public.payment_transactions enable row level security; alter table public.safety_reports enable row level security;
create policy "profiles readable" on public.profiles for select using (true);
create policy "profile owner update" on public.profiles for update using (id=auth.uid() and public.is_active_orvexa_user()) with check (id=auth.uid());
create policy "admins read admin roster" on public.admin_users for select using (user_id=auth.uid() or public.is_orvexa_admin());
create policy "admins manage restrictions" on public.account_restrictions for all using (public.is_orvexa_admin()) with check (public.is_orvexa_admin());
create policy "posts visible" on public.posts for select using (deleted_at is null and (visibility='public' or author_id=auth.uid() or public.is_orvexa_admin()));
create policy "active users create posts" on public.posts for insert with check (author_id=auth.uid() and public.is_active_orvexa_user());
create policy "owners edit posts" on public.posts for update using ((author_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin()) with check ((author_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin());
create policy "owners delete posts" on public.posts for delete using (author_id=auth.uid() or public.is_orvexa_admin());
create policy "follows readable" on public.follows for select using (true);
create policy "active users follow" on public.follows for insert with check (follower_id=auth.uid() and public.is_active_orvexa_user());
create policy "users unfollow" on public.follows for delete using (follower_id=auth.uid());
create policy "likes readable" on public.post_likes for select using (true);
create policy "active users like" on public.post_likes for insert with check (user_id=auth.uid() and public.is_active_orvexa_user());
create policy "users unlike" on public.post_likes for delete using (user_id=auth.uid());
create policy "comments readable" on public.comments for select using (deleted_at is null or author_id=auth.uid() or public.is_orvexa_admin());
create policy "active users comment" on public.comments for insert with check (author_id=auth.uid() and public.is_active_orvexa_user());
create policy "comment owners or admins update" on public.comments for update using ((author_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin()) with check ((author_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin());
create policy "communities readable" on public.communities for select using (true);
create policy "active users create communities" on public.communities for insert with check (owner_id=auth.uid() and public.is_active_orvexa_user());
create policy "community owners update" on public.communities for update using ((owner_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin()) with check ((owner_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin());
create policy "members can read membership" on public.community_members for select using (true);
create policy "active users join communities" on public.community_members for insert with check (user_id=auth.uid() and public.is_active_orvexa_user());
create policy "users leave or owner manages members" on public.community_members for delete using (user_id=auth.uid() or exists(select 1 from public.communities c where c.id=community_id and c.owner_id=auth.uid()) or public.is_orvexa_admin());
create policy "conversation participants read" on public.conversations for select using (public.is_conversation_member(id) or public.is_orvexa_admin());
create policy "active user creates conversation" on public.conversations for insert with check (created_by=auth.uid() and public.is_active_orvexa_user());
create policy "participants see membership" on public.conversation_members for select using (public.is_conversation_member(conversation_id) or public.is_orvexa_admin());
create policy "conversation creator adds self" on public.conversation_members for insert with check (user_id=auth.uid() and public.is_active_orvexa_user() and exists(select 1 from public.conversations c where c.id=conversation_id and c.created_by=auth.uid()));
create policy "participants read messages" on public.messages for select using (public.is_conversation_member(conversation_id) or public.is_orvexa_admin());
create policy "participants send messages" on public.messages for insert with check (sender_id=auth.uid() and public.is_active_orvexa_user() and public.is_conversation_member(conversation_id));
create policy "sellers manage listings" on public.market_listings for all using (seller_id=auth.uid() or public.is_orvexa_admin()) with check ((seller_id=auth.uid() and public.is_active_orvexa_user()) or public.is_orvexa_admin());
create policy "active listings public" on public.market_listings for select using (status='active' or seller_id=auth.uid() or public.is_orvexa_admin());
create policy "buyers and sellers see orders" on public.market_orders for select using (buyer_id=auth.uid() or seller_id=auth.uid() or public.is_orvexa_admin());
-- No client order writes: a trusted server must derive price from the listing and enforce inventory.
create policy "buyers read own payment attempts" on public.payment_transactions for select using (user_id=auth.uid() or public.is_orvexa_admin());
-- No client insert/update policies for payments: trusted server integrations must own payment state transitions.
create policy "reporter creates safety report" on public.safety_reports for insert with check (reporter_id=auth.uid() and public.is_active_orvexa_user());
create policy "reporter and admins read reports" on public.safety_reports for select using (reporter_id=auth.uid() or public.is_orvexa_admin());
create policy "admins update reports" on public.safety_reports for update using (public.is_orvexa_admin()) with check (public.is_orvexa_admin());

create table public.admin_audit_log (id uuid primary key default gen_random_uuid(), actor_id uuid not null references auth.users(id), action text not null, target_user_id uuid references auth.users(id), reason text not null, created_at timestamptz not null default now());
alter table public.admin_audit_log enable row level security;
create policy "admins read audit log" on public.admin_audit_log for select using (public.is_orvexa_admin());
