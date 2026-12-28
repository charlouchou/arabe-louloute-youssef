// Mémoire de Youssef : avis des utilisateurs et réécoute des appels, phrase par phrase.
// Actions (POST JSON, champ "action") :
//   avis    -> enregistre une remarque (sans compte)
//   ouvrir  -> associe une clé secrète à un appel qui commence ; efface les sons de plus de 30 jours
//   son     -> range le son d'une phrase (appel + clé)
//   relire  -> rend la transcription et les liens temporaires vers les sons (appel + clé)
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ALLOWED = ["https://charlouchou.github.io", "http://localhost:8000", "http://127.0.0.1:8000"];
// Plafonds quotidiens : la page est publique.
const CAPS: Record<string, number> = { avis: 50, ouvrir: 60, son: 1200, relire: 500 };
const CATS = ["youssef", "appel", "corrections", "mots", "histoires", "cartes", "mail", "autre"];
const EXT: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg" };
const BUCKET = "youssef-audio";
const JOURS = 30;

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fail = (status: number, message: string) => { throw { status, message }; };
const check = (error: { message: string } | null) => { if (error) fail(500, error.message); };

function ids(b: any) {
  const id = s(b.id, 41), cle = s(b.cle, 40).toLowerCase();
  if (!/^[a-z0-9]{6,40}$/.test(id) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(cle)) fail(400, "appel invalide");
  return { id, cle };
}
async function verifie(b: any) {
  const { id, cle } = ids(b);
  const { data, error } = await sb.from("youssef_cles").select("cle").eq("session_id", id).maybeSingle();
  check(error);
  if (data?.cle !== cle) fail(404, "appel introuvable");
  return id;
}

async function avis(b: any) {
  const texte = s(b.texte, 4000);
  if (!texte) fail(400, "avis vide");
  const cat = CATS.includes(b.cat) ? b.cat : "autre";
  const { error } = await sb.from("youssef_feedback").insert({ texte, cat, prenom: s(b.prenom, 40) });
  check(error);
  return { ok: true };
}

async function menage() {
  const limite = new Date(Date.now() - JOURS * 864e5).toISOString();
  const { data } = await sb.from("youssef_audio").select("path").lt("created_at", limite).limit(500);
  if (!data?.length) return;
  const paths = data.map((x) => x.path);
  const { error } = await sb.storage.from(BUCKET).remove(paths);
  if (!error) await sb.from("youssef_audio").delete().in("path", paths);
}

async function ouvrir(b: any) {
  const { id, cle } = ids(b);
  // Un ancien appel ne peut pas recevoir de clé après coup.
  const { data } = await sb.from("youssef_sessions").select("created_at").eq("id", id).maybeSingle();
  if (data && Date.now() - new Date(data.created_at).getTime() > 5 * 60e3) fail(404, "appel introuvable");
  const { error } = await sb.from("youssef_cles").insert({ session_id: id, cle });
  if (error && error.code !== "23505") check(error);
  await verifie(b);
  (globalThis as any).EdgeRuntime?.waitUntil(menage().catch((e) => console.error("menage", e)));
  return { ok: true };
}

async function son(b: any) {
  const id = await verifie(b);
  const turn = s(b.phrase, 80), ext = EXT[b.mime];
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(turn) || !ext || typeof b.son !== "string") fail(400, "son invalide");
  let octets = new Uint8Array();
  try { octets = Uint8Array.from(atob(b.son), (c) => c.charCodeAt(0)); } catch { fail(400, "son illisible"); }
  const path = `${id}/${turn}.${ext}`;
  const up = await sb.storage.from(BUCKET).upload(path, octets, { contentType: b.mime, upsert: true });
  check(up.error);
  const { error } = await sb.from("youssef_audio").upsert({ session_id: id, turn_id: turn, path });
  check(error);
  return { ok: true };
}

async function relire(b: any) {
  const id = await verifie(b);
  const [a, c] = await Promise.all([
    sb.from("youssef_sessions").select("id,date,created_at,level,turns,bilan").eq("id", id).maybeSingle(),
    sb.from("youssef_audio").select("turn_id,path").eq("session_id", id),
  ]);
  check(a.error); check(c.error);
  if (!a.data) fail(404, "appel introuvable");
  const sons: Record<string, string> = {};
  if (c.data?.length) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(c.data.map((x) => x.path), 7200);
    check(error);
    data?.forEach((u, i) => { if (u.signedUrl) sons[c.data![i].turn_id] = u.signedUrl; });
  }
  return { session: a.data, sons };
}

const ACTIONS: Record<string, (b: any) => Promise<unknown>> = { avis, ouvrir, son, relire };

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h: Record<string, string> = { "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json", "Vary": "Origin" };
  if (origin && ALLOWED.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  try {
    if (req.method !== "POST") fail(405, "POST seulement");
    const raw = await req.text();
    if (raw.length > 620_000) fail(413, "requête trop grande");
    const b = JSON.parse(raw || "{}");
    if (!Object.hasOwn(ACTIONS, b.action)) fail(400, "action inconnue");
    const { data: n, error } = await sb.rpc("youssef_bump", { p_action: b.action });
    check(error);
    if (Number(n) > CAPS[b.action]) fail(429, "Limite du jour atteinte. Réessaie demain !");
    return new Response(JSON.stringify(await ACTIONS[b.action](b)), { headers: h });
  } catch (e: any) {
    const status = typeof e?.status === "number" ? e.status : 500;
    console.error("youssef-memoire", status, e?.message ?? String(e));
    return new Response(JSON.stringify({ error: status === 500 ? "erreur du serveur" : e.message }), { status, headers: h });
  }
});
