const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://yjytbryyqxkuwjqlzgdn.supabase.co";
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_MwIiVvHy1M3P3Uy5q4fdfQ_XT7C5FE9";
export type SupabaseSession = { access_token: string; refresh_token: string; expires_at?: number; user: { id: string; email?: string } };
const SESSION_KEY = "warung-mih.auth.v1";
export function readSession(): SupabaseSession | null { try { const raw = localStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) as SupabaseSession : null; } catch { return null; } }
function saveSession(session: SupabaseSession | null) { if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session)); else localStorage.removeItem(SESSION_KEY); }
async function authRequest(path: string, body?: unknown, token?: string) {
 const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, { method:"POST", headers:{ apikey:SUPABASE_KEY, "Content-Type":"application/json", ...(token?{Authorization:`Bearer ${token}`}:{}) }, body:JSON.stringify(body??{}) });
 const payload = await response.json().catch(()=>({}));
 if (!response.ok) throw new Error(payload.msg || payload.message || payload.error_description || "Permintaan autentikasi gagal.");
 return payload;
}
export async function signIn(email:string,password:string) { const p=await authRequest("token?grant_type=password",{email,password}); if(!p.access_token||!p.refresh_token) throw new Error("Login belum menghasilkan sesi. Periksa verifikasi email."); const s:SupabaseSession={...p,expires_at:Math.floor(Date.now()/1000)+(p.expires_in??3600)}; saveSession(s); return s; }
export async function signUp(email:string,password:string) { return authRequest("signup",{email,password}); }
export async function signOut() { const s=readSession(); try { if(s) await fetch(`${SUPABASE_URL}/auth/v1/logout`,{method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${s.access_token}`}}); } finally { saveSession(null); } }
async function validAccessToken(fallback:string) { const c=readSession(); if(!c?.refresh_token||!c.expires_at||c.expires_at>Math.floor(Date.now()/1000)+60) return c?.access_token??fallback; const p=await authRequest("token?grant_type=refresh_token",{refresh_token:c.refresh_token}); const n:SupabaseSession={...p,expires_at:Math.floor(Date.now()/1000)+(p.expires_in??3600)}; saveSession(n); return n.access_token; }
export async function api<T>(tableOrRpc:string,options:{method?:string;query?:string;body?:unknown;prefer?:string;token:string;rpc?:boolean}):Promise<T> {
 const path=options.rpc?`rpc/${tableOrRpc}`:tableOrRpc; const token=await validAccessToken(options.token);
 const response=await fetch(`${SUPABASE_URL}/rest/v1/${path}${options.query?`?${options.query}`:""}`,{method:options.method??"GET",headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${token}`,...(options.body!==undefined?{"Content-Type":"application/json"}:{}),...(options.prefer?{Prefer:options.prefer}:{})},...(options.body!==undefined?{body:JSON.stringify(options.body)}:{})});
 const payload=await response.json().catch(()=>null); if(!response.ok) throw new Error(payload?.message||payload?.details||payload?.hint||"Permintaan data toko gagal."); return payload as T;
}
export function supabaseConfigReady(){return Boolean(SUPABASE_URL&&SUPABASE_KEY&&!SUPABASE_KEY.includes("REPLACE_WITH"));}
