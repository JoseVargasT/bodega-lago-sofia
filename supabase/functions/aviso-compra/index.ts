// Supabase Edge Function: aviso-compra
// Se ejecuta con un Database Webhook (INSERT en public.docs) y envía un correo
// a Adquisiciones cuando entra una solicitud de compra nueva.
//
// Secretos necesarios (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY  clave de https://resend.com
//   MAIL_FROM       remitente verificado, ej. "Bodega Lago Sofía <bodega@lagosofia.cl>"
//   MAIL_TO         destinatario, ej. diego.aguila@lagosofia.cl
//   APP_URL         dirección de la app en GitHub Pages
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen incluidos.

import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const p = await req.json();
    const r = p?.record;
    if (p?.type !== "INSERT" || r?.col !== "compras" || r?.data?.estado !== "por_comprar") {
      return new Response("ignorado");
    }
    const d = r.data;
    const fecha = new Date(d.fecha).toLocaleString("es-CL", {
      timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
    const titulo = d.tipo === "reposicion"
      ? `Reposición por stock crítico (validó ${d.validadoPor || "bodega"})`
      : `Solicitud de ${d.retira} · área ${d.area} · sala ${d.sala || "-"}`;
    const items = (d.items || [])
      .map((i: any) => `- ${i.n} × ${i.q}${i.d ? " (destino: " + i.d + ")" : ""}`).join("\n");
    const texto = `Hay una nueva solicitud de compra en la app Bodega Lago Sofía.\n\n${fecha} — ${titulo}\n${items}` +
      `${d.obs ? "\nObs.: " + d.obs : ""}\n\nRevisa y gestiona en la pestaña Compras: ${Deno.env.get("APP_URL") || ""}\n\nAviso automático de la app Bodega Lago Sofía`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("MAIL_FROM"),
        to: [Deno.env.get("MAIL_TO") || "diego.aguila@lagosofia.cl"],
        subject: `Bodega: nueva solicitud de compra${d.tipo === "reposicion" ? " (reposición)" : " de " + d.retira}`,
        text: texto,
      }),
    });
    if (!res.ok) return new Response("correo no enviado: " + (await res.text()), { status: 502 });

    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await sb.rpc("doc_merge", {
      p_col: "compras", p_id: r.id,
      p_patch: { notificadoCorreo: new Date().toISOString(), notificadoVia: "servidor" },
    });
    return new Response("ok");
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
