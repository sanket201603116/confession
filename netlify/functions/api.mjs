import { getStore } from "@netlify/blobs";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, "");
  const store = getStore("our-story");

  // ---- visit counter (no passcode needed) ----
  if (route === "visit") {
    let n = Number(await store.get("visits")) || 0;
    if (req.method === "POST") {
      n += 1;
      await store.set("visits", String(n));
    }
    return json({ visits: n });
  }

  // ---- everything below needs the passcode ----
  const secret = Netlify.env.get("WISH_PASSCODE");
  if (!secret) return json({ error: "WISH_PASSCODE is not set in Netlify." }, 500);
  const given = (req.headers.get("x-passcode") || "").trim().toLowerCase();
  if (given !== secret.trim().toLowerCase()) return json({ error: "wrong passcode" }, 401);

  const load = async () => (await store.get("wishes", { type: "json" })) || [];

  if (route === "wishes" && req.method === "GET") {
    return json({ wishes: await load() });
  }

  if (route === "wishes" && req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const text = String(body.text || "").trim().slice(0, 300);
    if (!text) return json({ error: "empty wish" }, 400);
    const wishes = await load();
    wishes.push({ id: crypto.randomUUID(), text, done: false, created: Date.now() });
    await store.setJSON("wishes", wishes);
    return json({ wishes });
  }

  if (route === "wishes/toggle" && req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const wishes = await load();
    const w = wishes.find((x) => x.id === body.id);
    if (!w) return json({ error: "not found" }, 404);
    w.done = !w.done;
    await store.setJSON("wishes", wishes);
    return json({ wishes });
  }

  if (route === "wishes/edit" && req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const text = String(body.text || "").trim().slice(0, 300);
    if (!text) return json({ error: "empty wish" }, 400);
    const wishes = await load();
    const w = wishes.find((x) => x.id === body.id);
    if (!w) return json({ error: "not found" }, 404);
    w.text = text;
    await store.setJSON("wishes", wishes);
    return json({ wishes });
  }

  if (route === "wishes/delete" && req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const wishes = (await load()).filter((x) => x.id !== body.id);
    await store.setJSON("wishes", wishes);
    return json({ wishes });
  }

  return json({ error: "not found" }, 404);
};

export const config = { path: "/api/*" };
