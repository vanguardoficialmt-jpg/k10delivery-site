// =====================================================================
// K10 Delivery · Taxa de entrega pela distância (19/12/2026)
// Edge Function do Supabase — arquivo único, sem dependências.
//
// POST /functions/v1/k10-taxa-entrega   { lat, lng }
//   -> { ok, ativo, id, km, fonte: "rua" | "reta", taxa (centavos), fora, maxKm }
//
// A distância é pela rua (OSRM, serviço gratuito do OpenStreetMap), da K10 até o
// ponto marcado. Se a rota não responder, o banco usa linha reta × fatorRua.
// O valor sai da tabela do CEO (k10_taxa_entrega) no banco, que grava a cotação:
// o pedido (k10_criar_pedido) aceita essa cotação por 30 minutos para o mesmo ponto.
//
// Segredos já existentes no projeto: SITE_ORIGINS, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// (ou K10_SERVICE_KEY / SUPABASE_SECRET_KEYS). Opcional: OSRM_URL.
// =====================================================================

// deno-lint-ignore-file no-explicit-any
type Json = Record<string, any>;

function env(k: string): string | undefined {
  const g: any = globalThis;
  return g.Deno?.env?.get(k) ?? g.process?.env?.[k];
}

function chaveSecretaNova(): string {
  try {
    const obj = JSON.parse(env("SUPABASE_SECRET_KEYS") ?? "{}");
    return String(obj?.default ?? Object.values(obj ?? {})[0] ?? "");
  } catch {
    return "";
  }
}

function config() {
  return {
    origens: (env("SITE_ORIGINS") ?? "https://k10delivery.com.br,https://www.k10delivery.com.br")
      .split(",").map((s) => s.trim()).filter(Boolean),
    supaUrl: env("SUPABASE_URL") ?? "",
    supaKey: env("K10_SERVICE_KEY") || env("SUPABASE_SERVICE_ROLE_KEY") || chaveSecretaNova(),
    osrm: (env("OSRM_URL") ?? "https://router.project-osrm.org").replace(/\/+$/, ""),
  };
}

function json(body: Json, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function rpc(fn: string, args: Json): Promise<any> {
  const c = config();
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: c.supaKey };
  if (c.supaKey.startsWith("eyJ")) headers.Authorization = `Bearer ${c.supaKey}`;
  const r = await fetch(`${c.supaUrl}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) });
  const txt = await r.text();
  let data: any = null;
  try { data = txt ? JSON.parse(txt) : null; } catch { data = { message: txt }; }
  if (!r.ok) {
    const e: any = new Error((data && (data.message || data.hint)) || `Erro ${r.status}`);
    e.status = r.status === 400 ? 400 : 502;
    throw e;
  }
  return data;
}

/** km pela rua da K10 até o ponto (null se o serviço de rotas não responder a tempo) */
async function kmPelaRua(o: { lat: number; lng: number }, lat: number, lng: number): Promise<number | null> {
  const c = config();
  const url = `${c.osrm}/route/v1/driving/${o.lng.toFixed(6)},${o.lat.toFixed(6)};${lng.toFixed(6)},${lat.toFixed(6)}?overview=false&alternatives=false&steps=false`;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4500);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": "K10Delivery-taxa/1.0 (k10delivery.com.br)" } });
    if (!r.ok) return null;
    const j: any = await r.json();
    const m = j && j.code === "Ok" && j.routes && j.routes[0] ? Number(j.routes[0].distance) : NaN;
    return isFinite(m) && m > 0 ? Math.round(m / 10) / 100 : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function cotar(req: Request): Promise<Response> {
  let b: any = null;
  try { b = await req.json(); } catch { b = null; }
  const lat = Number(b?.lat), lng = Number(b?.lng);
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ ok: false, erro: "Marque o local da entrega no mapa." }, 400);
  }
  const cfg = await rpc("k10__taxa_cfg", {});
  if (!cfg || cfg.ativo === false) return json({ ok: true, ativo: false });
  const o = { lat: Number(cfg?.origem?.lat), lng: Number(cfg?.origem?.lng) };
  if (!isFinite(o.lat) || !isFinite(o.lng)) return json({ ok: false, erro: "Endereço da K10 não configurado." }, 500);
  if (Math.abs(lat - o.lat) > 1 || Math.abs(lng - o.lng) > 1) {
    return json({ ok: false, erro: "Esse ponto fica muito longe de Cuiabá. Marque o local da entrega de novo." }, 400);
  }
  const rua = await kmPelaRua(o, lat, lng);
  const r = await rpc("k10__taxa_cotar", { p_lat: lat, p_lng: lng, p_km_rua: rua, p_gravar: true });
  if (!r || r.ativo === false) return json({ ok: true, ativo: false });
  return json({ ok: true, ativo: true, id: r.id, km: r.km, fonte: r.fonte, taxa: r.taxa, fora: !!r.fora, maxKm: r.maxKm });
}

function cabecalhosCors(req: Request): Record<string, string> {
  const c = config();
  const origem = req.headers.get("origin") ?? "";
  const permitido = c.origens.includes(origem);
  return {
    "Access-Control-Allow-Origin": permitido ? origem : (c.origens[0] ?? ""),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Vary": "Origin",
  };
}

export async function handler(req: Request): Promise<Response> {
  const cors = cabecalhosCors(req);
  const com = (res: Response) => {
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const c = config();
    if (!c.supaUrl || !c.supaKey) return com(json({ ok: false, erro: "Taxa de entrega ainda não configurada." }, 500));
    if (req.method !== "POST") return com(json({ ok: false, erro: "Use POST." }, 405));
    return com(await cotar(req));
  } catch (e: any) {
    console.error("k10-taxa-entrega", e);
    const st = e?.status === 400 ? 400 : 500;
    return com(json({ ok: false, erro: st === 400 ? String(e.message || "Dados inválidos.") : "Não consegui calcular a taxa agora." }, st));
  }
}

const g: any = globalThis;
if (g.Deno?.serve) g.Deno.serve(handler);
