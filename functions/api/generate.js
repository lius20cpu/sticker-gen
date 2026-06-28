// Cloudflare Pages Function — same-origin proxy to OpenAI.
// Modes:
//   "plan"     -> POST /v1/chat/completions (gpt-5.5 writes the image prompts)
//   "edit"     -> POST /v1/images/edits     (gpt-image-2 / gpt-image-1.5, uses the photo)
//   "generate" -> POST /v1/images/generations
// The user's API key is supplied per request and never stored.

export async function onRequestPost({ request }) {
  let body;
  try { body = await request.json(); }
  catch { return json({ error: { message: "Invalid JSON body" } }, 400); }

  const { apiKey, mode, payload, imageB64 } = body || {};
  if (!apiKey || typeof apiKey !== "string") return json({ error: { message: "缺少 API key" } }, 400);
  if (!payload || typeof payload !== "object") return json({ error: { message: "缺少 payload" } }, 400);

  try {
    let r;
    if (mode === "plan") {
      r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(payload),
      });
    } else if (mode === "edit") {
      if (!imageB64) return json({ error: { message: "缺少參考照片" } }, 400);
      const bytes = Uint8Array.from(atob(imageB64), (c) => c.charCodeAt(0));
      const form = new FormData();
      form.append("image", new Blob([bytes], { type: "image/png" }), "photo.png");
      for (const [k, v] of Object.entries(payload)) form.append(k, String(v));
      r = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });
    } else {
      r = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(payload),
      });
    }
    const text = await r.text();
    return new Response(text, { status: r.status, headers: { "Content-Type": "application/json; charset=utf-8" } });
  } catch (e) {
    return json({ error: { message: "代理請求失敗：" + (e && e.message) } }, 502);
  }
}

export async function onRequest({ request }) {
  if (request.method === "POST") return;
  return new Response("Method Not Allowed", { status: 405 });
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: { "Content-Type": "application/json; charset=utf-8" } });
}
