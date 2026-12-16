'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type Post = { id: string; body: string; created_at: string; author_id: string; media_path: string | null; content_format?: string; profiles?: { username: string; display_name: string | null } | null };
type Profile = { id: string; username: string; display_name: string; bio: string; avatar_url?: string | null };
type Community = { id: string; name: string; description: string; owner_id: string };
type Listing = { id: string; title: string; description: string; price_kes: number; seller_id: string };

const nav = [
  ['Explore / Discover', '/explore', '⌕'], ['Messages', '/messages', '✉'], ['Studio', '/studio', '▣'],
  ['Communities', '/communities', '♧'], ['Market', '/market', '🛍'], ['Business', '/business', '▥'],
  ['News', '/news', '▤'], ['Creator', '/creator', '✦'], ['Discover', '/discover', '⌕'],
  ['Orvexa AI', '/ai', '✧'], ['My profile', '/profile', '◉'], ['Safety', '/safety', '♢'],
  ['Create post', '/create', '＋'], ['Shorts', '/shorts', '▷'], ['Reels', '/reels', '▰'],
] as const;
const titles: Record<string, string> = {
  explore: 'Explore', discover: 'Discover', messages: 'Messages', studio: 'Studio', communities: 'Communities', market: 'Market', business: 'Business', news: 'News', creator: 'Creator studio', ai: 'Orvexa AI', profile: 'My profile', safety: 'Safety', create: 'Create a post', shorts: 'Shorts', reels: 'Reels',
};

export default function SectionPage() {
  const params = useParams<{ section: string }>();
  const section = (params?.section ?? '').toLowerCase();
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [conversations, setConversations] = useState<{ id: string; other: string }[]>([]);
  const [activeConversation, setActiveConversation] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const say = (text: string) => setNotice(text);
  const load = useCallback(async () => {
    if (!supabase) return;
    const { data: auth } = await supabase.auth.getUser();
    const current = auth.user;
    setUser(current);
    if (current) {
      const { data: mine } = await supabase.from('profiles').select('id,username,display_name,bio,avatar_url').eq('id', current.id).maybeSingle();
      setProfile(mine as Profile | null);
    }
    if (['explore', 'discover'].includes(section)) {
      const [p, c, f] = await Promise.all([
        supabase.from('profiles').select('id,username,display_name,bio,avatar_url').limit(60),
        supabase.from('communities').select('id,name,description,owner_id').order('created_at', { ascending: false }).limit(30),
        supabase.from('posts').select('id,body,created_at,author_id,media_path,content_format,profiles!posts_author_id_fkey(username,display_name)').eq('visibility', 'public').is('deleted_at', null).order('created_at', { ascending: false }).limit(30),
      ]);
      setProfiles((p.data ?? []) as Profile[]); setCommunities((c.data ?? []) as Community[]); setPosts((f.data ?? []) as unknown as Post[]);
    }
    if (['news', 'shorts', 'reels'].includes(section)) {
      let req = supabase.from('posts').select('id,body,created_at,author_id,media_path,content_format,profiles!posts_author_id_fkey(username,display_name)').eq('visibility', 'public').is('deleted_at', null).order('created_at', { ascending: false }).limit(40);
      if (section === 'shorts' || section === 'reels') req = req.eq('content_format', section === 'shorts' ? 'short' : 'reel').not('media_path', 'is', null);
      const { data } = await req; setPosts((data ?? []) as unknown as Post[]);
    }
    if (section === 'communities') {
      const { data } = await supabase.from('communities').select('id,name,description,owner_id').order('created_at', { ascending: false }).limit(60);
      setCommunities((data ?? []) as Community[]);
    }
    if (['market', 'business'].includes(section)) {
      let req = supabase.from('market_listings').select('id,title,description,price_kes,seller_id').eq('status', 'active').order('created_at', { ascending: false }).limit(60);
      if (section === 'business' && current) req = req.eq('seller_id', current.id);
      const { data } = await req; setListings((data ?? []) as Listing[]);
    }
    if (section === 'studio' || section === 'creator') {
      const { data } = current ? await supabase.from('posts').select('id,body,created_at,author_id,media_path,content_format,profiles!posts_author_id_fkey(username,display_name)').eq('author_id', current.id).is('deleted_at', null).order('created_at', { ascending: false }).limit(40) : { data: [] };
      setPosts((data ?? []) as unknown as Post[]);
    }
    if (section === 'messages' && current) {
      const { data: memberships } = await supabase.from('conversation_members').select('conversation_id').eq('user_id', current.id);
      const ids = (memberships ?? []).map((r: any) => r.conversation_id);
      if (ids.length) {
        const { data: allMembers } = await supabase.from('conversation_members').select('conversation_id,user_id').in('conversation_id', ids);
        const otherIds = [...new Set((allMembers ?? []).map((m: any) => m.user_id).filter((id: string) => id !== current.id))];
        const { data: people } = otherIds.length ? await supabase.from('profiles').select('id,username,display_name').in('id', otherIds) : { data: [] };
        const names = new Map((people ?? []).map((p: any) => [p.id, p.display_name || `@${p.username}`]));
        setConversations(ids.map((id: string) => ({ id, other: names.get((allMembers ?? []).find((m: any) => m.conversation_id === id && m.user_id !== current.id)?.user_id) ?? 'Conversation' })));
      } else setConversations([]);
    }
  }, [section]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!supabase || !activeConversation) return;
    const refresh = async () => { const { data } = await supabase!.from('messages').select('id,body,sender_id,created_at').eq('conversation_id', activeConversation).is('deleted_at', null).order('created_at'); setMessages(data ?? []); };
    void refresh();
    const channel = supabase.channel(`messages-${activeConversation}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConversation}` }, () => void refresh()).subscribe();
    return () => { void supabase!.removeChannel(channel); };
  }, [activeConversation]);

  const filteredProfiles = useMemo(() => profiles.filter(p => `${p.username} ${p.display_name} ${p.bio}`.toLowerCase().includes(query.toLowerCase())), [profiles, query]);
  const filteredCommunities = useMemo(() => communities.filter(c => `${c.name} ${c.description}`.toLowerCase().includes(query.toLowerCase())), [communities, query]);
  if (!supabase) return <main className="setup"><div className="setup-card"><h1>Connect Orvexa</h1><p>Supabase is not configured for this build. Add the Supabase URL and publishable key to enable account features.</p><Link href="/auth" className="button">Sign in</Link></div></main>;

  async function requireUser() { if (!user) { say('Please sign in first.'); return false; } return true; }
  async function createPost(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = new FormData(e.currentTarget); const body = String(form.get('body') ?? '').trim(); if (!body) return;
    setBusy(true); const { error } = await supabase!.from('posts').insert({ author_id: user.id, body, visibility: 'public' }); setBusy(false); if (error) say(error.message); else { e.currentTarget.reset(); say('Your post is published.'); await load(); }
  }
  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = new FormData(e.currentTarget); const username = String(form.get('username') ?? '').trim(); const display_name = String(form.get('display_name') ?? '').trim(); const bio = String(form.get('bio') ?? '').trim();
    const { error } = await supabase!.from('profiles').update({ username, display_name, bio, updated_at: new Date().toISOString() }).eq('id', user.id); say(error ? error.message : 'Profile saved.'); if (!error) await load();
  }
  async function createCommunity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = new FormData(e.currentTarget); const name = String(form.get('name') ?? '').trim(); const description = String(form.get('description') ?? '').trim();
    const { data, error } = await supabase!.from('communities').insert({ owner_id: user.id, name, description }).select('id').single();
    if (error) return say(error.message); if (data) await supabase!.from('community_members').insert({ community_id: data.id, user_id: user.id, role: 'owner' }); e.currentTarget.reset(); say('Community created.'); await load();
  }
  async function joinCommunity(id: string) { if (!(await requireUser())) return; const { error } = await supabase!.from('community_members').insert({ community_id: id, user_id: user.id }); say(error ? (error.code === '23505' ? 'You are already a member.' : error.message) : 'Joined community.'); }
  async function createListing(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = new FormData(e.currentTarget); const title = String(form.get('title') ?? '').trim(); const description = String(form.get('description') ?? '').trim(); const price_kes = Number(form.get('price_kes'));
    if (!Number.isFinite(price_kes) || price_kes < 0) return say('Enter a valid price in KES.'); const { error } = await supabase!.from('market_listings').insert({ seller_id: user.id, title, description, price_kes: Math.round(price_kes), status: 'active' }); say(error ? error.message : 'Listing published. Checkout is not connected yet.'); if (!error) { e.currentTarget.reset(); await load(); }
  }
  async function startChat(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = new FormData(e.currentTarget); const handle = String(form.get('username') ?? '').trim().replace(/^@/, '');
    const { data: recipient, error: findError } = await supabase!.from('profiles').select('id').eq('username', handle).maybeSingle(); if (findError || !recipient) return say('Could not find that member.');
    const { data: id, error } = await supabase!.rpc('create_direct_conversation', { other_user: recipient.id }); if (error) return say(error.message); setActiveConversation(id); await load();
  }
  async function sendMessage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!user || !activeConversation) return; const form = e.currentTarget; const body = String(new FormData(form).get('body') ?? '').trim(); if (!body) return;
    const { error } = await supabase!.from('messages').insert({ conversation_id: activeConversation, sender_id: user.id, body }); if (error) say(error.message); else { form.reset(); const { data } = await supabase!.from('messages').select('id,body,sender_id,created_at').eq('conversation_id', activeConversation).order('created_at'); setMessages(data ?? []); }
  }
  async function report(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = new FormData(e.currentTarget); const category = String(form.get('category') ?? 'other'); const details = String(form.get('details') ?? '').trim(); const targetHandle = String(form.get('target_user_id') ?? '').trim().replace(/^@/, ''); let target_user_id: string | null = null;
    if (targetHandle) { const { data: target } = await supabase!.from('profiles').select('id').eq('username', targetHandle).maybeSingle(); if (!target) return say('That member username was not found.'); target_user_id = target.id; }
    const { error } = await supabase!.from('safety_reports').insert({ reporter_id: user.id, category, details, target_user_id }); say(error ? error.message : 'Report sent to the safety team.'); if (!error) e.currentTarget.reset();
  }
  async function follow(id: string) { if (!(await requireUser())) return; const { error } = await supabase!.from('follows').insert({ follower_id: user.id, following_id: id }); say(error ? (error.code === '23505' ? 'Already following.' : error.message) : 'You are now following this member.'); }
  async function uploadVideo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!(await requireUser())) return; const form = e.currentTarget; const data = new FormData(form); const file = data.get('video') as File; const caption = String(data.get('caption') ?? '').trim();
    if (!file || !file.size) return say('Choose an MP4 or WebM video first.'); if (!['video/mp4', 'video/webm'].includes(file.type)) return say('Please use an MP4 or WebM video.'); if (file.size > 100 * 1024 * 1024) return say('Videos must be 100 MB or smaller.');
    setBusy(true); const path = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`; const { error: uploadError } = await supabase!.storage.from('orvexa-media').upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) { setBusy(false); return say(uploadError.message.includes('Bucket not found') ? 'Video storage is not set up yet. Apply migration 002_media_storage.sql first.' : uploadError.message); }
    const { data: publicFile } = supabase!.storage.from('orvexa-media').getPublicUrl(path); const { error } = await supabase!.from('posts').insert({ author_id: user.id, body: caption || 'A new Orvexa video', visibility: 'public', media_path: publicFile.publicUrl, content_format: section === 'shorts' ? 'short' : 'reel' }); setBusy(false); say(error ? error.message : 'Video published.'); if (!error) { form.reset(); await load(); }
  }

  const postCards = (items: Post[]) => items.length ? items.map(post => <article className="post" key={post.id}><div className="postMeta"><div className="avatar">{(post.profiles?.display_name || post.profiles?.username || 'O').slice(0, 1).toUpperCase()}</div><div><b>{post.profiles?.display_name || post.profiles?.username || 'Orvexa member'}</b><small>@{post.profiles?.username || 'member'} · {new Date(post.created_at).toLocaleString()}</small></div></div>{post.media_path && <video className="socialVideo" controls playsInline preload="metadata" src={post.media_path} />}{post.body && <p>{post.body}</p>}</article>) : <div className="empty">Nothing here yet. Check back soon.</div>;
  const title = titles[section] ?? 'Orvexa';
  return <main className="workspace"><header className="workspaceTop"><Link className="brand" href="/"><span>✳</span> Orvexa</Link><div className="topRight">{user ? <><span className="userTag">{profile?.display_name || user.email}</span><button className="ghost" onClick={async () => { await supabase!.auth.signOut(); location.href = '/auth'; }}>Sign out</button></> : <Link className="button small" href="/auth">Sign in</Link>}</div></header><div className="workspaceLayout"><aside className="workspaceNav"><Link className="homeLink" href="/">⌂ &nbsp; Home feed</Link>{nav.map(([label, href, icon]) => <Link className={href === `/${section}` ? 'selected' : ''} key={href} href={href}><span>{icon}</span>{label}</Link>)}</aside><section className="workspaceMain"><div className="sectionHeading"><div><p className="eyebrow">ORVEXA · COMMUNITY</p><h1>{title}</h1></div>{section !== 'messages' && <Link className="button small" href="/create">＋ Create post</Link>}</div>{notice && <div className="notice">{notice}</div>}
    {['explore', 'discover'].includes(section) && <><p className="sectionIntro">Find people, conversations, and communities worth following.</p><input className="searchBox" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search members and communities…"/><h2 className="subhead">Members</h2><div className="memberGrid">{filteredProfiles.map(p => <article className="memberCard" key={p.id}><div className="avatar">{(p.display_name || p.username).slice(0, 1).toUpperCase()}</div><b>{p.display_name || p.username}</b><small>@{p.username}</small><p>{p.bio || 'Orvexa community member'}</p>{user?.id !== p.id && <button className="button small" onClick={() => void follow(p.id)}>Follow</button>}</article>)}</div><h2 className="subhead">Communities</h2><div className="memberGrid">{filteredCommunities.map(c => <article className="memberCard" key={c.id}><b>{c.name}</b><p>{c.description || 'A place to connect around shared interests.'}</p><Link className="textLink" href="/communities">View communities →</Link></article>)}</div><h2 className="subhead">Recent posts</h2>{postCards(posts)}</>}
    {section === 'messages' && <><p className="sectionIntro">Private conversations with other Orvexa members.</p><form className="inlineForm" onSubmit={startChat}><input name="username" placeholder="Start a chat — enter username" required/><button className="button">New chat</button></form><div className="chatLayout"><div className="chatList">{conversations.map(c => <button className={activeConversation === c.id ? 'chatPick active' : 'chatPick'} key={c.id} onClick={() => setActiveConversation(c.id)}>{c.other}</button>)}{!conversations.length && <p className="muted">No chats yet. Start one by username.</p>}</div><div className="chatPanel">{activeConversation ? <><div className="messagesList">{messages.map(m => <div className={m.sender_id === user?.id ? 'bubble mine' : 'bubble'} key={m.id}>{m.body}<small>{new Date(m.created_at).toLocaleTimeString()}</small></div>)}</div><form className="inlineForm" onSubmit={sendMessage}><input name="body" placeholder="Write a message…" maxLength={10000} required/><button className="button">Send</button></form></> : <div className="empty">Choose a conversation or start a new one.</div>}</div></div></>}
    {section === 'communities' && <><p className="sectionIntro">Find your people, or start a group around something you care about.</p>{user && <form className="panelForm" onSubmit={createCommunity}><h2>Create a community</h2><input name="name" placeholder="Community name" minLength={2} maxLength={80} required/><textarea name="description" placeholder="What is this community about?"/><button className="button">Create community</button></form>}<div className="memberGrid">{communities.map(c => <article className="memberCard" key={c.id}><div className="communityIcon">♧</div><b>{c.name}</b><p>{c.description || 'A place to connect around shared interests.'}</p><button className="button small" onClick={() => void joinCommunity(c.id)}>Join</button></article>)}</div></>}
    {section === 'market' && <><p className="sectionIntro">Browse member listings. Buying and checkout are not enabled yet.</p>{user && <form className="panelForm" onSubmit={createListing}><h2>List something for sale</h2><input name="title" placeholder="Listing title" minLength={2} maxLength={120} required/><textarea name="description" placeholder="Describe the item or service"/><label>Price in KES<input name="price_kes" type="number" min="0" step="1" required/></label><button className="button">Publish listing</button></form>}<div className="listingGrid">{listings.map(l => <article className="listingCard" key={l.id}><div className="listingPhoto">▧</div><h3>{l.title}</h3><p>{l.description}</p><b>KES {Number(l.price_kes).toLocaleString()}</b><button className="ghost" onClick={() => say('Orders and M-Pesa checkout are not connected yet.')}>Contact seller</button></article>)}</div></>}
    {section === 'business' && <><p className="sectionIntro">Your seller workspace. Create and manage the listings associated with your account.</p>{user ? <><form className="panelForm" onSubmit={createListing}><h2>Publish a business listing</h2><input name="title" placeholder="Product or service" minLength={2} maxLength={120} required/><textarea name="description" placeholder="Description and details"/><label>Price in KES<input name="price_kes" type="number" min="0" step="1" required/></label><button className="button">Publish listing</button></form><h2 className="subhead">Your active listings</h2>{listings.map(l => <article className="businessRow" key={l.id}><div><b>{l.title}</b><p>{l.description}</p></div><b>KES {Number(l.price_kes).toLocaleString()}</b></article>)}</> : <div className="empty">Sign in to manage your listings.</div>}</>}
    {section === 'news' && <><p className="sectionIntro">Latest public updates shared by the Orvexa community.</p>{postCards(posts)}</>}
    {section === 'studio' && <><p className="sectionIntro">Create and manage your posts and media.</p>{user ? <><form className="panelForm" onSubmit={createPost}><h2>Publish an update</h2><textarea name="body" placeholder="Share an update with your community…" maxLength={5000} required/><button className="button" disabled={busy}>Publish</button></form><h2 className="subhead">Your posts</h2>{postCards(posts)}</> : <div className="empty">Sign in to use Studio.</div>}</>}
    {section === 'creator' && <><p className="sectionIntro">A snapshot of your creator activity and published content.</p>{user ? <><div className="statsGrid"><div className="statCard"><b>{posts.length}</b><span>Recent posts</span></div><div className="statCard"><b>{posts.filter(p => p.media_path).length}</b><span>Videos</span></div><div className="statCard"><b>{profile?.username ? `@${profile.username}` : '—'}</b><span>Your handle</span></div></div><Link className="button" href="/studio">Open Studio</Link><h2 className="subhead">Recent content</h2>{postCards(posts)}</> : <div className="empty">Sign in to view creator tools.</div>}</>}
    {section === 'profile' && <>{user && profile ? <><form className="panelForm" onSubmit={saveProfile}><h2>Edit your public profile</h2><label>Username<input name="username" defaultValue={profile.username} pattern="[A-Za-z0-9_]{3,24}" required/></label><label>Display name<input name="display_name" defaultValue={profile.display_name} maxLength={80}/></label><label>Bio<textarea name="bio" defaultValue={profile.bio} maxLength={500}/></label><button className="button">Save profile</button></form><div className="profilePreview"><div className="avatar large">{(profile.display_name || profile.username).slice(0, 1).toUpperCase()}</div><h2>{profile.display_name || profile.username}</h2><p>@{profile.username}</p><p>{profile.bio}</p></div></> : <div className="empty">Sign in to manage your profile.</div>}</>}
    {section === 'safety' && <><p className="sectionIntro">Report harmful behavior or content. Reports are private to you and the safety team.</p>{user ? <form className="panelForm" onSubmit={report}><h2>Send a safety report</h2><label>What is this about?<select name="category"><option value="harassment">Harassment</option><option value="spam">Spam or scam</option><option value="impersonation">Impersonation</option><option value="unsafe_content">Unsafe content</option><option value="other">Other</option></select></label><label>Member username (optional)<input name="target_user_id" placeholder="For now, enter a member UUID if you have it"/></label><label>Details<textarea name="details" placeholder="Tell us what happened…" maxLength={4000}/></label><button className="button">Submit report</button></form> : <div className="empty">Sign in to submit a safety report.</div>}</>}
    {section === 'create' && <>{user ? <><p className="sectionIntro">Share something with the community.</p><form className="panelForm" onSubmit={createPost}><textarea name="body" placeholder="What would you like to share?" maxLength={5000} required/><button className="button" disabled={busy}>Publish post</button></form><div className="callout"><div><b>Making a video?</b><p>Upload a short video to Shorts or Reels.</p></div><Link href="/shorts" className="button small">Create video</Link></div></> : <div className="empty">Sign in to create posts.</div>}</>}
    {['shorts', 'reels'].includes(section) && <><p className="sectionIntro">Short-form video from Orvexa creators. Upload MP4 or WebM up to 100 MB.</p>{user && <form className="panelForm" onSubmit={uploadVideo}><h2>Upload a {section === 'shorts' ? 'Short' : 'Reel'}</h2><input type="file" name="video" accept="video/mp4,video/webm" required/><textarea name="caption" placeholder="Add a caption…" maxLength={5000}/><button className="button" disabled={busy}>{busy ? 'Uploading…' : 'Publish video'}</button><small>Video uploads require the Orvexa public-media bucket to be enabled.</small></form>}{postCards(posts)}</>}
    {section === 'ai' && <><p className="sectionIntro">AI-assisted tools for creators.</p><div className="aiCard"><span className="aiSpark">✧</span><h2>Connect an AI provider to activate Orvexa AI</h2><p>The app does not have a model provider or API key configured. Once you choose a provider, this section can support caption drafting, idea generation, and content assistance. Keys must be kept server-side.</p><Link className="textLink" href="/studio">Continue creating without AI →</Link></div></>}
    {!titles[section] && <div className="empty">This section is not available yet.</div>}
    </section></div></main>;
}
