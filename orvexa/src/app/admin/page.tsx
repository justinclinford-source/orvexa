import { createClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import AdminUsers, { AdminUserRow } from './AdminUsers';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
export default async function AdminPage() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL; const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const auth=await createSupabaseServerClient();
  if(!url||!key||!service||!auth)return <main className="adminGate"><h1>Admin is not configured</h1><p>Set Supabase URL, publishable key, and server-only service role key.</p></main>;
  const {data:{user}}=await auth.auth.getUser();
  if(!user)return <main className="adminGate"><h1>Staff sign-in required</h1><p><Link href="/auth">Sign in</Link> with an authorized Orvexa admin account.</p></main>;
  const {data:role}=await auth.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();
  if(!role)return <main className="adminGate"><h1>Not authorized</h1><p>This private operations console is restricted to designated staff.</p></main>;
  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
  const [{data:userPage,error:userError},{data:restrictions}]=await Promise.all([admin.auth.admin.listUsers({page:1,perPage:100}),admin.from('account_restrictions').select('user_id,status,reason')]);
  if(userError)return <main className="adminGate"><h1>Could not load users</h1><p>{userError.message}</p></main>;
  const restrictionMap=new Map((restrictions??[]).map(r=>[r.user_id,r]));
  const rows:AdminUserRow[]=(userPage?.users??[]).map(u=>{const r=restrictionMap.get(u.id);return{id:u.id,email:u.email??'No email',username:String(u.user_metadata?.username??'member'),createdAt:u.created_at,status:r?.status==='suspended'?'Suspended':r?.status==='removed'?'Removed':'Active',reason:r?.reason??''}});
  return <main className="adminPage"><header className="adminHeader"><Link href="/" className="brand">✳ Orvexa <small>OPS</small></Link><span>Signed in as {user.email}</span><Link href="/">Back to Orvexa ↗</Link></header><section className="adminContent"><AdminUsers initialUsers={rows}/></section><style>{`body{background:#f3f7f4}.adminPage{min-height:100vh;color:#17251f}.adminHeader{height:62px;background:#14231f;color:white;display:flex;align-items:center;padding:0 max(16px,calc((100vw - 1180px)/2));gap:22px}.adminHeader .brand{font-weight:800;font-size:16px;color:white;text-decoration:none}.adminHeader small{font-size:8px;letter-spacing:1px;color:#8ccaae}.adminHeader span{margin-left:auto;font-size:10px;color:#c3d1ca}.adminHeader>a:last-child{font-size:10px;color:#9fe2c2;text-decoration:none}.adminContent{max-width:1180px;margin:auto;padding:26px 20px}.adminGate{min-height:100vh;display:grid;align-content:center;justify-items:center;background:#f4f7f5;text-align:center;padding:25px}.adminGate h1{font-size:22px}.adminGate p{font-size:12px;color:#75837b}.adminGate a{color:#15966a}`}</style></main>;
}
