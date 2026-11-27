const encoder = new TextEncoder();
let kickPublicKeyCache = null;
let kickPublicKeyCachedAt = 0;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders },
  });
}

function secureEqual(left, right) {
  const a = encoder.encode(String(left ?? ""));
  const b = encoder.encode(String(right ?? ""));
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

function isAdminRequest(request, env) {
  const token = env.ADMIN_API_TOKEN || "";
  const header = request.headers.get("authorization") || "";
  return token.length >= 32 && secureEqual(header, `Bearer ${token}`);
}

function requireAdmin(request, env) {
  return isAdminRequest(request, env) ? null : json({ error: "unauthorized" }, 401);
}

async function audit(env, actor, action, details = {}) {
  try {
    await env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, details_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(),
      String(actor?.id || "system"),
      String(actor?.name || "System"),
      String(actor?.role || "system"),
      action,
      JSON.stringify(details),
    ).run();
    return true;
  } catch (error) {
    console.error("audit insert failed", error);
    return false;
  }
}

async function parseBody(request) {
  try { return await request.json(); }
  catch { return null; }
}

function cleanText(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

function approvalMentionData(env) {
  const parseIds = (value) => String(value || "").split(",").map((id) => id.trim()).filter((id) => /^\d{15,25}$/.test(id));
  const users = parseIds(env.DISCORD_APPROVAL_USER_IDS);
  const roles = parseIds(env.DISCORD_APPROVAL_ROLE_IDS);
  const text = [...users.map((id) => `<@${id}>`), ...roles.map((id) => `<@&${id}>`)].join(" ");
  return { text, allowed_mentions: { parse: [], users, roles } };
}

function cleanHttpUrl(value, max = 500) {
  const raw = cleanText(value, max);
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) return "";
    return parsed.toString();
  } catch { return ""; }
}

function parseCollaborationUrl(value) {
  try {
    const url = new URL(cleanText(value, 800));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let platform = '', providerId = '', canonicalUrl = '';
    if (['youtu.be', 'youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
      if (host === 'youtu.be') providerId = url.pathname.split('/').filter(Boolean)[0] || '';
      else if (url.pathname === '/watch') providerId = url.searchParams.get('v') || '';
      else { const parts = url.pathname.split('/').filter(Boolean); if (['embed', 'shorts', 'live'].includes(parts[0])) providerId = parts[1] || ''; }
      if (!/^[A-Za-z0-9_-]{11}$/.test(providerId)) return null;
      platform = 'youtube'; canonicalUrl = `https://www.youtube.com/watch?v=${providerId}`;
    } else if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
      const parts = url.pathname.split('/').filter(Boolean);
      if (!['p', 'reel', 'reels', 'tv'].includes(parts[0]) || !/^[A-Za-z0-9_-]{4,40}$/.test(parts[1] || '')) return null;
      platform = 'instagram'; providerId = parts[1];
      canonicalUrl = `https://www.instagram.com/${parts[0] === 'reels' ? 'reel' : parts[0]}/${providerId}/`;
    } else if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      const match = url.pathname.match(/\/video\/(\d{8,30})/);
      if (!match) return null;
      platform = 'tiktok'; providerId = match[1]; canonicalUrl = `https://www.tiktok.com${url.pathname}`;
    } else return null;
    return { platform, provider_id: providerId, video_id: `${platform}:${providerId}`, video_url: canonicalUrl };
  } catch { return null; }
}

function htmlMeta(html, property) {
  const safe = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${safe}["'][^>]+content=["']([^"']+)["'][^>]*>`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${safe}["'][^>]*>`, 'i'),
  ];
  for (const pattern of patterns) { const match = html.match(pattern); if (match) return match[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'"); }
  return '';
}

async function previewCollaboration(rawUrl) {
  const parsed = parseCollaborationUrl(rawUrl);
  if (!parsed) return null;
  let title = '', partner = '', thumbnail_url = '';
  try {
    if (parsed.platform === 'youtube') {
      const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.video_url)}&format=json`, { headers: { accept: 'application/json' } });
      const meta = await response.json().catch(() => ({}));
      if (response.ok) { title = cleanText(meta.title, 180); partner = cleanText(meta.author_name, 120); thumbnail_url = cleanHttpUrl(meta.thumbnail_url, 500); }
      if (!thumbnail_url) thumbnail_url = `https://i.ytimg.com/vi/${parsed.provider_id}/hqdefault.jpg`;
    } else if (parsed.platform === 'tiktok') {
      const response = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(parsed.video_url)}`, { headers: { accept: 'application/json' } });
      const meta = await response.json().catch(() => ({}));
      if (response.ok) { title = cleanText(meta.title, 180); partner = cleanText(meta.author_name, 120); thumbnail_url = cleanHttpUrl(meta.thumbnail_url, 500); }
    } else {
      const response = await fetch(parsed.video_url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; ButterflyGirlPreview/1.0)', accept: 'text/html' }, redirect: 'follow' });
      if (response.ok) {
        const html = (await response.text()).slice(0, 1_500_000);
        title = cleanText(htmlMeta(html, 'og:title'), 180);
        thumbnail_url = cleanHttpUrl(htmlMeta(html, 'og:image'), 500);
        partner = cleanText(htmlMeta(html, 'og:site_name') || 'Instagram', 120);
      }
    }
  } catch (error) { console.warn('collaboration preview provider error', parsed.platform, error); }
  return { ...parsed, title, partner, thumbnail_url, thumbnail_found: Boolean(thumbnail_url) };
}

async function isReachableImage(value) {
  const safe = cleanHttpUrl(value, 1000);
  if (!safe || !safe.startsWith('https://')) return false;
  try {
    const url = new URL(safe);
    const host = url.hostname.toLowerCase();
    // Reject IP literals (including IPv6) and non-public IPv4 ranges before fetching.
    // User-supplied image URLs must not be usable as an SSRF primitive.
    if (!host || host.startsWith('[') || host.includes(':') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return false;
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const octets = ipv4.slice(1).map(Number);
      if (octets.some((n) => n > 255) ||
          octets[0] === 0 || octets[0] === 10 || octets[0] === 127 || octets[0] >= 224 ||
          (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) ||
          (octets[0] === 169 && octets[1] === 254) ||
          (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
          (octets[0] === 192 && (octets[1] === 0 || octets[1] === 168)) ||
          (octets[0] === 198 && (octets[1] === 18 || octets[1] === 19)) ||
          (octets[0] === 203 && octets[1] === 0 && octets[2] === 113)) return false;
    }
    const response = await fetch(safe, { headers: { range: 'bytes=0-1023', accept: 'image/*' }, redirect: 'error' });
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const length = Number(response.headers.get('content-length') || 0);
    const ok = response.ok && type.startsWith('image/') && (!length || length <= 8 * 1024 * 1024);
    try { await response.body?.cancel(); } catch {}
    return ok;
  } catch { return false; }
}

async function publicCollaborations(env) {
  const result = await env.DB.prepare(
    `SELECT id, video_id, platform, video_url, thumbnail_url, title, partner, category, date, role, description, tags_json, sort_order
     FROM collaborations WHERE published = 1 ORDER BY sort_order ASC, created_at DESC`
  ).all();
  return (result.results || []).map((row) => ({
    id: row.id, video_id: row.video_id,
    provider_id: String(row.video_id || '').includes(':') ? String(row.video_id).split(':').slice(1).join(':') : row.video_id,
    platform: row.platform || 'youtube',
    video_url: row.video_url || `https://www.youtube.com/watch?v=${row.video_id}`,
    youtube_url: row.video_url || `https://www.youtube.com/watch?v=${row.video_id}`,
    thumbnail_url: row.thumbnail_url || `https://i.ytimg.com/vi/${row.video_id}/hqdefault.jpg`,
    title: row.title, partner: row.partner, category: row.category, date: row.date,
    role: row.role, description: row.description, tags: safeJson(row.tags_json, []), published: true,
  }));
}

function safeJson(value, fallback) {
  try { return JSON.parse(value); } catch { return fallback; }
}

async function isLocked(env) {
  const row = await env.DB.prepare("SELECT setting_value FROM app_settings WHERE setting_key = 'site_lockdown'").first();
  return row?.setting_value === "1";
}

function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromBase64(value) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
async function sessionCryptoKey(env) {
  const secret = String(env.SESSION_ENCRYPTION_KEY || "");
  if (secret.length < 32) throw new Error("SESSION_ENCRYPTION_KEY must be configured with at least 32 characters");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptSessionSecret(env, value) {
  const key = await sessionCryptoKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(String(value || "")));
  return `${toBase64(iv)}.${toBase64(new Uint8Array(encrypted))}`;
}
async function decryptSessionSecret(env, value) {
  const [ivPart, dataPart] = String(value || "").split(".");
  if (!ivPart || !dataPart) throw new Error("Invalid encrypted session secret");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(ivPart) }, await sessionCryptoKey(env), fromBase64(dataPart));
  return new TextDecoder().decode(plain);
}


function museumGitHubConfig(env) {
  const owner = String(env.GITHUB_OWNER || "youssefehabyoussef").trim();
  const repo = String(env.GITHUB_REPO || "Butt3rflyGirl").trim();
  const branch = String(env.GITHUB_BRANCH || "main").trim();
  const token = String(env.GITHUB_TOKEN || "");
  if (!token || !owner || !repo || !branch) throw new Error("museum_github_storage_not_configured");
  return { owner, repo, branch, token };
}

async function githubContents(env, path) {
  const cfg = museumGitHubConfig(env);
  const api = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(cfg.branch)}`;
  const response = await fetch(api, { headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "ButterflyGirl-Museum" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`github_contents_read_failed_${response.status}`);
  return response.json();
}

async function saveMuseumImageToGitHub(env, path, bytes, contentType, message) {
  const cfg = museumGitHubConfig(env);
  let binary = "";
  const chunk = 0x8000;
  const data = new Uint8Array(bytes);
  for (let i = 0; i < data.length; i += chunk) binary += String.fromCharCode(...data.subarray(i, i + chunk));
  const body = { message, content: btoa(binary), branch: cfg.branch };
  const api = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(api, { method: "PUT", headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "ButterflyGirl-Museum" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`github_image_upload_failed_${response.status}`);
  return true;
}

async function deleteMuseumImageFromGitHub(env, path) {
  const cfg = museumGitHubConfig(env);
  const existing = await githubContents(env, path);
  if (!existing?.sha) return;
  const api = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(api, { method: "DELETE", headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "ButterflyGirl-Museum" }, body: JSON.stringify({ message: `Remove Secret Museum image ${path}`, sha: existing.sha, branch: cfg.branch }) });
  if (!response.ok && response.status !== 404) throw new Error(`github_image_delete_failed_${response.status}`);
}

function museumImageUrl(request, imageId) {
  const url = new URL(`/v1/public/museum-images/${encodeURIComponent(String(imageId || ""))}`, request.url);
  return url.toString();
}

function museumMimeType(objectKey) {
  const ext = String(objectKey || "").split(".").pop().toLowerCase();
  return ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" })[ext] || "application/octet-stream";
}

async function publicMuseumImage(env, imageId, request) {
  const row = await env.DB.prepare(
    "SELECT id, object_key, original_name FROM museum_images WHERE id=? AND published=1"
  ).bind(imageId).first();
  if (!row) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

  const objectKey = String(row.object_key || "");
  // Legacy external links remain directly rendered by the listing endpoint. New uploads
  // must be repository-relative and confined to the Museum upload directory.
  if (!objectKey.startsWith("app/static/uploads/museum/") || objectKey.includes("..") || objectKey.startsWith("/")) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }

  // Check the Worker edge cache after confirming the image is still published.
  // This keeps private GitHub API calls and rate-limit usage low without allowing
  // an unpublished image to remain accessible through a stale cache entry.
  const cacheKey = new Request(request.url, { method: "GET" });
  const edgeCache = typeof caches !== "undefined" ? caches.default : null;
  if (edgeCache) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) return cached;
    } catch (error) {
      console.warn("Museum image cache lookup failed", typeName(error));
    }
  }

  let cfg;
  try {
    cfg = museumGitHubConfig(env);
  } catch (error) {
    console.warn("Museum image storage is not configured", typeName(error));
    return new Response("Image storage unavailable", { status: 503, headers: { "cache-control": "no-store" } });
  }
  const api = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${objectKey.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(cfg.branch)}`;
  let response;
  try {
    response = await fetch(api, {
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: "application/vnd.github.raw+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "ButterflyGirl-Museum",
      },
    });
  } catch (error) {
    console.warn("Museum image storage request failed", typeName(error));
    return new Response("Image storage unavailable", { status: 502, headers: { "cache-control": "no-store" } });
  }
  if (response.status === 404) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (!response.ok) {
    console.warn("Museum image storage returned an error", response.status);
    return new Response("Image storage unavailable", { status: 502, headers: { "cache-control": "no-store" } });
  }

  const imageResponse = new Response(response.body, {
    status: 200,
    headers: {
      "content-type": museumMimeType(objectKey),
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
    },
  });
  if (edgeCache) {
    try { await edgeCache.put(cacheKey, imageResponse.clone()); }
    catch (error) { console.warn("Museum image cache write failed", typeName(error)); }
  }
  return imageResponse;
}

function typeName(error) {
  return error && error.constructor ? error.constructor.name : "Error";
}

async function publicMuseumImages(env, request) {
  const result = await env.DB.prepare(
    `SELECT id, object_key, original_name, title, artist, attribution, source_url, license_name
     FROM museum_images WHERE published = 1 ORDER BY sort_order ASC, created_at DESC`
  ).all();
  return (result.results || []).map((row) => ({
    id: row.id,
    src: String(row.object_key || "").startsWith("https://") ? row.object_key : museumImageUrl(request, row.id),
    title: row.title,
    artist: row.artist,
    attribution: row.attribution,
    source_url: row.source_url,
    license: row.license_name,
  }));
}

async function eventSnapshot(env, eventId) {
  const event = await env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(eventId).first();
  if (!event) return null;
  const participants = await env.DB.prepare(
    `SELECT p.id, p.display_name, p.category, p.avatar_url, p.sort_order, p.status,
       COUNT(v.id) AS vote_count,
       ROUND(AVG(v.rating), 2) AS average_rating
     FROM event_participants p LEFT JOIN event_votes v
       ON v.event_id = p.event_id AND v.participant_id = p.id
     WHERE p.event_id = ? GROUP BY p.id ORDER BY p.sort_order ASC, p.created_at ASC`
  ).bind(eventId).all();
  const people = participants.results || [];
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    status: event.status,
    vote_seconds: event.vote_seconds,
    current_participant_id: event.current_participant_id,
    vote_open_until: event.vote_open_until,
    started_at: event.started_at,
    ended_at: event.ended_at,
    participants: people.map((p) => ({
      ...p,
      vote_count: Number(p.vote_count || 0),
      average_rating: p.average_rating == null ? null : Number(p.average_rating),
      is_current: p.id === event.current_participant_id,
    })),
  };
}

async function publicEvent(env, eventId) {
  if (!eventId) {
    const active = await env.DB.prepare(
      `SELECT id FROM events WHERE status IN ('live','paused') ORDER BY updated_at DESC LIMIT 1`
    ).first();
    if (!active) return null;
    eventId = active.id;
  }
  return eventSnapshot(env, eventId);
}

async function recoverStaleCollaborationApprovals(env) {
  const stale = await env.DB.prepare(
    `SELECT * FROM collaboration_requests
     WHERE status='processing' AND updated_at < datetime('now', '-5 minutes')
     ORDER BY updated_at ASC LIMIT 50`
  ).all();

  for (const request of stale.results || []) {
    const item = safeJson(request.payload_json, {});
    let completed = false;
    let terminalReason = "";

    if (request.action === "create") {
      const created = item.id
        ? await env.DB.prepare("SELECT id, video_id FROM collaborations WHERE id=?").bind(item.id).first()
        : null;
      if (created && String(created.video_id) === String(item.video_id)) {
        completed = true;
      } else if (created) {
        terminalReason = "collaboration_payload_mismatch";
      } else if (item.video_id) {
        const duplicate = await env.DB.prepare("SELECT id FROM collaborations WHERE video_id=?").bind(item.video_id).first();
        if (duplicate) terminalReason = "duplicate_video_exists";
      }
    } else if (request.action === "delete") {
      const existing = await env.DB.prepare("SELECT id FROM collaborations WHERE id=?").bind(request.target_id).first();
      completed = !existing;
    } else if (request.action === "update") {
      const existing = await env.DB.prepare("SELECT * FROM collaborations WHERE id=?").bind(request.target_id).first();
      if (!existing) {
        terminalReason = "collaboration_not_found";
      } else {
        const same = String(existing.video_id) === String(item.video_id) &&
          String(existing.platform || "youtube") === String(item.platform || "youtube") &&
          String(existing.video_url || "") === String(item.video_url || "") &&
          String(existing.thumbnail_url || "") === String(item.thumbnail_url || "") &&
          String(existing.title || "") === String(item.title || "") &&
          String(existing.partner || "") === String(item.partner || "") &&
          String(existing.category || "") === String(item.category || "") &&
          String(existing.date || "") === String(item.date || "") &&
          String(existing.role || "") === String(item.role || "") &&
          String(existing.description || "") === String(item.description || "") &&
          String(existing.tags_json || "[]") === JSON.stringify(item.tags || []) &&
          Number(existing.sort_order || 0) === Number(item.sort_order || 0);
        completed = same;
      }
    }

    if (completed) {
      await env.DB.prepare(
        "UPDATE collaboration_requests SET status='approved', failure_reason=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='processing'"
      ).bind(request.id).run();
      await audit(env, { id: "system", name: "Approval recovery", role: "system" }, "COLLABORATION_REQUEST_RECOVERED", {
        request_id: request.id, request_action: request.action, result: "already_applied",
      });
    } else if (terminalReason) {
      await env.DB.prepare(
        "UPDATE collaboration_requests SET status='rejected', failure_reason=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='processing'"
      ).bind(terminalReason, request.id).run();
      await audit(env, { id: "system", name: "Approval recovery", role: "system" }, "COLLABORATION_REQUEST_RECOVERY_FAILED", {
        request_id: request.id, request_action: request.action, error: terminalReason,
      });
    } else {
      await env.DB.prepare(
        `UPDATE collaboration_requests SET status='pending', reviewed_by=NULL, reviewer_name=NULL,
         reviewer_role=NULL, reviewed_at=NULL, failure_reason='processing_timeout_recovered', updated_at=CURRENT_TIMESTAMP
         WHERE id=? AND status='processing'`
      ).bind(request.id).run();
    }
  }
}

async function getKickPublicKey() {
  if (kickPublicKeyCache && Date.now() - kickPublicKeyCachedAt < 60 * 60 * 1000) return kickPublicKeyCache;
  const response = await fetch("https://api.kick.com/public/v1/public-key", { cf: { cacheTtl: 3600 } });
  if (!response.ok) throw new Error(`Kick public key request failed: ${response.status}`);
  const text = (await response.text()).trim();
  let pem = text;
  try {
    const parsed = JSON.parse(text);
    pem = parsed.public_key || parsed.publicKey || parsed.data?.public_key || text;
  } catch {}
  const match = pem.match(/-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/);
  if (!match) throw new Error("Kick public key response was not PEM SPKI");
  const base64 = match[1].replace(/\s+/g, "");
  const binary = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "spki", binary,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false, ["verify"]
  );
  kickPublicKeyCache = key;
  kickPublicKeyCachedAt = Date.now();
  return key;
}

async function verifyKickWebhook(request, rawBody, env) {
  const messageId = request.headers.get("Kick-Event-Message-Id") || "";
  const timestamp = request.headers.get("Kick-Event-Message-Timestamp") || "";
  const signature = request.headers.get("Kick-Event-Signature") || "";
  if (!messageId || !timestamp || !signature) return false;
  const parsedTime = Date.parse(timestamp);
  const maxAge = Number(env.KICK_WEBHOOK_MAX_AGE_SECONDS || 600);
  if (!Number.isFinite(parsedTime) || Math.abs(Date.now() - parsedTime) > maxAge * 1000) return false;
  try {
    const key = await getKickPublicKey();
    const sig = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
    const signedMessage = `${messageId}.${timestamp}.${rawBody}`;
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sig, encoder.encode(signedMessage));
  } catch (error) {
    console.error("Kick webhook verification failed", error);
    return false;
  }
}

async function receiveKickWebhook(request, env) {
  const rawBody = await request.text();
  if (rawBody.length > 250_000) return json({ error: "payload_too_large" }, 413);
  if (!(await verifyKickWebhook(request, rawBody, env))) return json({ error: "invalid_signature" }, 401);
  const messageId = request.headers.get("Kick-Event-Message-Id");
  const eventType = request.headers.get("Kick-Event-Type") || "unknown";
  const delivery = await env.DB.prepare(
    "INSERT OR IGNORE INTO kick_webhook_deliveries (message_id, event_type) VALUES (?, ?)"
  ).bind(messageId, eventType).run();
  if (!(delivery.meta?.changes > 0)) return json({ ok: true, duplicate: true });

  let payload;
  try { payload = JSON.parse(rawBody); }
  catch { return json({ error: "invalid_json" }, 400); }

  if (eventType !== "chat.message.sent") return json({ ok: true, ignored: true });
  const content = String(payload.content ?? "").trim();
  if (!/^(?:[1-9]|10)$/.test(content)) return json({ ok: true, ignored: true });
  const sender = payload.sender || {};
  const broadcaster = payload.broadcaster || {};
  if (sender.is_anonymous || !sender.user_id) return json({ ok: true, ignored: true });

  const now = Date.now();
  const event = await env.DB.prepare(
    `SELECT * FROM events WHERE status = 'live' AND current_participant_id IS NOT NULL
       AND vote_open_until IS NOT NULL AND vote_open_until > ?
     ORDER BY updated_at DESC LIMIT 1`
  ).bind(now).first();
  if (!event) return json({ ok: true, ignored: true });
  if (event.kick_broadcaster_user_id && String(broadcaster.user_id || "") !== String(event.kick_broadcaster_user_id)) {
    return json({ ok: true, ignored: true });
  }
  const participant = await env.DB.prepare(
    "SELECT id FROM event_participants WHERE id = ? AND event_id = ?"
  ).bind(event.current_participant_id, event.id).first();
  if (!participant) return json({ ok: true, ignored: true });

  const voteId = crypto.randomUUID();
  const result = await env.DB.prepare(
    `INSERT OR IGNORE INTO event_votes
       (id, event_id, participant_id, kick_user_id, kick_username, rating, kick_message_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    voteId, event.id, participant.id, String(sender.user_id), cleanText(sender.username, 80),
    Number(content), messageId
  ).run();
  return json({ ok: true, accepted: result.meta?.changes > 0 });
}

async function subscribeKickEvents(env) {
  const clientId = env.KICK_CLIENT_ID || "";
  const clientSecret = env.KICK_CLIENT_SECRET || "";
  const broadcasterId = env.KICK_BROADCASTER_USER_ID || "";
  if (!clientId || !clientSecret || !broadcasterId) return { ok: false, error: "missing_kick_credentials_or_broadcaster_id" };
  const tokenResponse = await fetch("https://id.kick.com/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
  });
  const tokenData = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) return { ok: false, error: "kick_token_request_failed", status: tokenResponse.status, details: tokenData };
  const response = await fetch("https://api.kick.com/public/v1/events/subscriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${tokenData.access_token}`, "content-type": "application/json" },
    body: JSON.stringify({
      method: "webhook",
      broadcaster_user_id: Number(broadcasterId),
      events: [{ name: "chat.message.sent", version: 1 }],
    }),
  });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data: body };
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "GET" && path === "/health") {
    let database = false;
    try {
      const result = await env.DB.prepare("SELECT 1 AS ok").first();
      database = Number(result?.ok) === 1;
    } catch (error) {
      console.warn("Health check database probe failed", typeName(error));
    }

    let storage = false;
    const storageConfigured = Boolean(env.GITHUB_TOKEN && env.GITHUB_OWNER && env.GITHUB_REPO);
    if (storageConfigured) {
      try {
        const cfg = museumGitHubConfig(env);
        const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`, {
          headers: {
            Authorization: `Bearer ${cfg.token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "ButterflyGirl-Museum-HealthCheck",
          },
        });
        storage = response.ok;
      } catch (error) {
        console.warn("Health check GitHub probe failed", typeName(error));
      }
    }
    const healthy = database && storageConfigured && storage;
    return json({
      status: healthy ? "ok" : "degraded",
      service: "butterflygirl-admin-worker",
      database,
      storage,
      storage_configured: storageConfigured,
      storage_mode: storageConfigured ? "github" : "disabled",
    }, healthy ? 200 : 503);
  }


  if (method === "GET" && path === "/v1/public/collaborations") {
    return json({ items: await publicCollaborations(env) }, 200, { "cache-control": "public, max-age=30" });
  }
  if (method === "GET" && path === "/v1/public/museum-images") {
    return json({ items: await publicMuseumImages(env, request) }, 200, { "cache-control": "public, max-age=60" });
  }
  const publicMuseumImageMatch = path.match(/^\/v1\/public\/museum-images\/([^/]+)$/);
  if (method === "GET" && publicMuseumImageMatch) {
    return publicMuseumImage(env, decodeURIComponent(publicMuseumImageMatch[1]), request);
  }
  if (method === "GET" && path === "/v1/public/events/active") {
    return json({ event: await publicEvent(env, null) }, 200, { "cache-control": "no-store" });
  }
  if (method === "GET" && path.startsWith("/v1/public/events/")) {
    const eventId = decodeURIComponent(path.split("/").pop());
    const event = await publicEvent(env, eventId);
    return event ? json({ event }, 200, { "cache-control": "no-store" }) : json({ error: "not_found" }, 404);
  }
  if (method === "POST" && path === "/webhooks/kick") return receiveKickWebhook(request, env);

  if (!path.startsWith("/v1/admin/")) return json({ error: "not_found" }, 404);
  const authError = requireAdmin(request, env);
  if (authError) return authError;

  const isSessionEndpoint = path === "/v1/admin/oauth-sessions" || /^\/v1\/admin\/oauth-sessions\//.test(path);
  const isAuditRecordEndpoint = path === "/v1/admin/audit-logs/record";
  if (method !== "GET" && path !== "/v1/admin/site-settings" && !isSessionEndpoint && !isAuditRecordEndpoint && await isLocked(env)) {
    return json({ error: "site_locked", message: "لوحة التحكم في وضع القراءة فقط بسبب إيقاف الطوارئ." }, 423);
  }

  if (method === "GET" && path === "/v1/admin/site-settings") {
    const row = await env.DB.prepare("SELECT setting_value, updated_at FROM app_settings WHERE setting_key='site_lockdown'").first();
    const reason = await env.DB.prepare("SELECT setting_value FROM app_settings WHERE setting_key='site_lockdown_reason'").first();
    return json({ lockdown: row?.setting_value === "1", reason: reason?.setting_value || "", updated_at: row?.updated_at || null });
  }
  if (method === "PUT" && path === "/v1/admin/site-settings") {
    const body = await parseBody(request);
    const lockdown = body?.lockdown === true;
    const reason = cleanText(body?.reason, 300);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('site_lockdown', ?, CURRENT_TIMESTAMP) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=CURRENT_TIMESTAMP`).bind(lockdown ? "1" : "0"),
      env.DB.prepare(`INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES ('site_lockdown_reason', ?, CURRENT_TIMESTAMP) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=CURRENT_TIMESTAMP`).bind(reason),
    ]);
    return json({ ok: true, lockdown, reason });
  }

  if (path === "/v1/admin/oauth-sessions" && method === "POST") {
    const body = await parseBody(request);
    const id = cleanText(body?.id, 120);
    const userId = cleanText(body?.user_id, 32);
    if (!id || !userId || !body?.access_token || !body?.refresh_token || !body?.expires_at) {
      return json({ error: "incomplete_oauth_session" }, 400);
    }
    const accessEnc = await encryptSessionSecret(env, body.access_token);
    const refreshEnc = await encryptSessionSecret(env, body.refresh_token);
    await env.DB.prepare(
      `INSERT INTO oauth_sessions (id, user_id, username, access_token_enc, refresh_token_enc, expires_at, role)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, userId, cleanText(body.username, 100), accessEnc, refreshEnc, Number(body.expires_at), cleanText(body.role, 20)).run();
    await audit(env, { id: userId, name: cleanText(body.username, 100), role: cleanText(body.role, 20) }, "ADMIN_LOGIN", {});
    return json({ ok: true });
  }
  const oauthSessionMatch = path.match(/^\/v1\/admin\/oauth-sessions\/([^/]+)$/);
  if (oauthSessionMatch && method === "GET") {
    const id = decodeURIComponent(oauthSessionMatch[1]);
    const row = await env.DB.prepare("SELECT * FROM oauth_sessions WHERE id=?").bind(id).first();
    if (!row) return json({ error: "session_not_found" }, 404);
    return json({ session: {
      id: row.id, user_id: row.user_id, username: row.username,
      access_token: await decryptSessionSecret(env, row.access_token_enc),
      refresh_token: await decryptSessionSecret(env, row.refresh_token_enc),
      expires_at: row.expires_at, role: row.role,
    } });
  }
  if (oauthSessionMatch && method === "PUT") {
    const id = decodeURIComponent(oauthSessionMatch[1]);
    const body = await parseBody(request);
    if (!body?.access_token || !body?.refresh_token || !body?.expires_at) return json({ error: "incomplete_oauth_session" }, 400);
    const accessEnc = await encryptSessionSecret(env, body.access_token);
    const refreshEnc = await encryptSessionSecret(env, body.refresh_token);
    const result = await env.DB.prepare(
      "UPDATE oauth_sessions SET access_token_enc=?, refresh_token_enc=?, expires_at=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"
    ).bind(accessEnc, refreshEnc, Number(body.expires_at), id).run();
    if (!(result.meta?.changes > 0)) return json({ error: "session_not_found" }, 404);
    return json({ ok: true });
  }
  if (oauthSessionMatch && method === "DELETE") {
    const id = decodeURIComponent(oauthSessionMatch[1]);
    const row = await env.DB.prepare("SELECT user_id, username, role FROM oauth_sessions WHERE id=?").bind(id).first();
    await env.DB.prepare("DELETE FROM oauth_sessions WHERE id=?").bind(id).run();
    if (row) await audit(env, { id: row.user_id, name: row.username, role: row.role }, "ADMIN_LOGOUT", {});
    return json({ ok: true });
  }

  if (method === "GET" && path === "/v1/admin/stats") {
    const [collabs, museum, events, logs] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS n FROM collaborations WHERE published = 1").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM museum_images WHERE published = 1").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM events").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM audit_logs").first(),
    ]);
    return json({ collaborations: collabs?.n || 0, museum_images: museum?.n || 0, events: events?.n || 0, audit_logs: logs?.n || 0 });
  }

  if (path === "/v1/admin/collaborations/preview" && method === "GET") {
    const preview = await previewCollaboration(url.searchParams.get('url'));
    return preview ? json(preview, 200, { "cache-control": "private, max-age=120" }) : json({ error: "supported_youtube_instagram_tiktok_url_required" }, 400);
  }

  if (path === "/v1/admin/collaborations" && method === "GET") {
    const result = await env.DB.prepare("SELECT * FROM collaborations ORDER BY sort_order ASC, created_at DESC").all();
    return json({ items: (result.results || []).map((row) => ({
      ...row, platform: row.platform || 'youtube',
      provider_id: String(row.video_id || '').includes(':') ? String(row.video_id).split(':').slice(1).join(':') : row.video_id,
      video_url: row.video_url || `https://www.youtube.com/watch?v=${row.video_id}`,
      thumbnail_url: row.thumbnail_url || `https://i.ytimg.com/vi/${row.video_id}/hqdefault.jpg`,
      tags: safeJson(row.tags_json, [])
    })) });
  }
  if (path === "/v1/admin/collaborations" && method === "POST") {
    const body = await parseBody(request);
    const actor = body?.actor || {};
    const parsed = parseCollaborationUrl(body?.video_url || body?.youtube_url || body?.url);
    const title = cleanText(body?.title, 180);
    const thumbnail = cleanHttpUrl(body?.thumbnail_url, 1000);
    if (!parsed || !title) return json({ error: "valid_supported_video_url_and_title_required" }, 400);
    if (!thumbnail || !(await isReachableImage(thumbnail))) return json({ error: "thumbnail_required_or_unavailable" }, 422);
    const tags = Array.isArray(body?.tags) ? body.tags.map((v) => cleanText(v, 40)).filter(Boolean).slice(0, 20) : [];
    const media = {
      id: cleanText(body?.id, 80) || crypto.randomUUID(), ...parsed,
      title, partner: cleanText(body?.partner || "ButterflyGirl", 120),
      category: cleanText(body?.category || "Other", 60), date: cleanText(body?.date, 40),
      role: cleanText(body?.role, 100), description: cleanText(body?.description, 1200),
      tags, thumbnail_url: thumbnail, sort_order: Number(body?.sort_order || 0), published: true,
    };
    if (body?.id) {
      if (!['developer', 'admin', 'co_owner'].includes(String(actor.role || ''))) return json({ error: 'full_access_required_for_edit' }, 403);
      const result = await env.DB.prepare(
        `UPDATE collaborations SET video_id=?, platform=?, video_url=?, thumbnail_url=?, title=?, partner=?, category=?, date=?, role=?, description=?, tags_json=?, sort_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
      ).bind(media.video_id, media.platform, media.video_url, media.thumbnail_url, media.title, media.partner, media.category, media.date,
        media.role, media.description, JSON.stringify(tags), media.sort_order, media.id).run();
      if (!(result.meta?.changes > 0)) return json({ error: 'not_found' }, 404);
      return json({ ok: true, id: media.id, updated: true });
    }
    const requestId = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO collaboration_requests (id, action, target_id, payload_json, requested_by, requester_name, requester_role)
       VALUES (?, 'create', NULL, ?, ?, ?, ?)`
    ).bind(requestId, JSON.stringify(media), cleanText(actor.id, 100), cleanText(actor.name, 100), cleanText(actor.role, 30)).run();
    let notified = false;
    if (env.DISCORD_APPROVAL_WEBHOOK_URL) {
      try {
        const mentions = approvalMentionData(env);
        const notify = await fetch(env.DISCORD_APPROVAL_WEBHOOK_URL, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ content: `${mentions.text}\nطلب موافقة جديد لإضافة تعاون: **${media.title}**\nصاحب الطلب: ${cleanText(actor.name, 80)} (${cleanText(actor.role, 30)})`.trim(), allowed_mentions: mentions.allowed_mentions }),
        });
        notified = notify.ok;
      } catch (error) { console.warn('approval webhook notification failed', error); }
    }
    await audit(env, actor, 'COLLABORATION_APPROVAL_REQUESTED', { request_id: requestId, request_action: 'create', title: media.title, platform: media.platform, notification_sent: notified });
    return json({ ok: true, pending: true, request_id: requestId, notification_sent: notified }, 202);
  }

  const collabMatch = path.match(/^\/v1\/admin\/collaborations\/([^/]+)$/);
  if (collabMatch && method === "DELETE") {
    const id = decodeURIComponent(collabMatch[1]);
    const body = await parseBody(request);
    const actor = body?.actor || {};
    const existing = await env.DB.prepare("SELECT id, title FROM collaborations WHERE id=?").bind(id).first();
    if (!existing) return json({ error: 'not_found' }, 404);
    const pending = await env.DB.prepare("SELECT id FROM collaboration_requests WHERE target_id=? AND action='delete' AND status='pending' LIMIT 1").bind(id).first();
    if (pending) return json({ error: 'delete_request_already_pending', request_id: pending.id }, 409);
    const requestId = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO collaboration_requests (id, action, target_id, payload_json, requested_by, requester_name, requester_role)
       VALUES (?, 'delete', ?, '{}', ?, ?, ?)`
    ).bind(requestId, id, cleanText(actor.id, 100), cleanText(actor.name, 100), cleanText(actor.role, 30)).run();
    let notified = false;
    if (env.DISCORD_APPROVAL_WEBHOOK_URL) {
      try {
        const mentions = approvalMentionData(env);
        const notify = await fetch(env.DISCORD_APPROVAL_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ content: `${mentions.text}\nطلب موافقة جديد لحذف تعاون: **${cleanText(existing.title, 150)}**`.trim(), allowed_mentions: mentions.allowed_mentions }) });
        notified = notify.ok;
      } catch (error) { console.warn('approval webhook notification failed', error); }
    }
    await audit(env, actor, 'COLLABORATION_APPROVAL_REQUESTED', { request_id: requestId, request_action: 'delete', collaboration_id: id, title: existing.title, notification_sent: notified });
    return json({ ok: true, pending: true, request_id: requestId, notification_sent: notified }, 202);
  }
  if (collabMatch && method === "PATCH") {
    const id = decodeURIComponent(collabMatch[1]);
    const body = await parseBody(request);
    const result = await env.DB.prepare("UPDATE collaborations SET published=?, sort_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(body?.published === false ? 0 : 1, Number(body?.sort_order || 0), id).run();
    if (!(result.meta?.changes > 0)) return json({ error: "not_found" }, 404);
    return json({ ok: true });
  }

  if (path === '/v1/admin/collaboration-requests' && method === 'GET') {
    // Recover stale approvals only after checking whether their D1 operation already landed.
    await recoverStaleCollaborationApprovals(env);
    const result = await env.DB.prepare(
      `SELECT * FROM collaboration_requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 250`
    ).all();
    return json({ items: (result.results || []).map((row) => ({ ...row, payload: safeJson(row.payload_json, {}) })) });
  }
  const approvalMatch = path.match(/^\/v1\/admin\/collaboration-requests\/([^/]+)\/(approve|reject)$/);
  if (approvalMatch && method === 'POST') {
    const requestId = decodeURIComponent(approvalMatch[1]);
    const decision = approvalMatch[2];
    const body = await parseBody(request);
    const actor = body?.actor || {};
    if (!['developer', 'admin', 'co_owner'].includes(String(actor.role || ''))) return json({ error: 'full_access_required' }, 403);
    const pending = await env.DB.prepare("SELECT * FROM collaboration_requests WHERE id=? AND status='pending'").bind(requestId).first();
    if (!pending) return json({ error: 'request_not_pending_or_not_found' }, 409);
    if (decision === 'reject') {
      const result = await env.DB.prepare("UPDATE collaboration_requests SET status='rejected', reviewed_by=?, reviewer_name=?, reviewer_role=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
        .bind(cleanText(actor.id, 100), cleanText(actor.name, 100), cleanText(actor.role, 30), requestId).run();
      if (!(result.meta?.changes > 0)) return json({ error: 'request_already_handled' }, 409);
      await audit(env, actor, 'COLLABORATION_REQUEST_REJECTED', { request_id: requestId, request_action: pending.action });
      return json({ ok: true, status: 'rejected' });
    }
    const claim = await env.DB.prepare("UPDATE collaboration_requests SET status='processing', reviewed_by=?, reviewer_name=?, reviewer_role=?, reviewed_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
      .bind(cleanText(actor.id, 100), cleanText(actor.name, 100), cleanText(actor.role, 30), requestId).run();
    if (!(claim.meta?.changes > 0)) return json({ error: 'request_already_handled' }, 409);
    try {
      if (pending.action === 'create') {
        const item = safeJson(pending.payload_json, {});
        if (!item.video_id || !item.thumbnail_url) throw new Error('invalid_collaboration_payload');
        const existingById = await env.DB.prepare("SELECT id, video_id FROM collaborations WHERE id=?").bind(item.id).first();
        if (existingById) {
          if (String(existingById.video_id) !== String(item.video_id)) throw new Error("collaboration_payload_mismatch");
          // Previous attempt inserted the content but did not finalize the request.
        } else {
          const existingByVideo = await env.DB.prepare("SELECT id FROM collaborations WHERE video_id=?").bind(item.video_id).first();
          if (existingByVideo) throw new Error("duplicate_video_exists");
          if (!(await isReachableImage(item.thumbnail_url))) throw new Error('thumbnail_no_longer_available');
          await env.DB.prepare(
            `INSERT INTO collaborations (id, video_id, platform, video_url, thumbnail_url, title, partner, category, date, role, description, tags_json, published, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
          ).bind(item.id, item.video_id, item.platform, item.video_url, item.thumbnail_url, item.title, item.partner, item.category,
            item.date, item.role, item.description, JSON.stringify(item.tags || []), Number(item.sort_order || 0)).run();
        }
      } else if (pending.action === 'delete') {
        // Deleting an already absent row means a previous interrupted attempt succeeded.
        await env.DB.prepare("DELETE FROM collaborations WHERE id=?").bind(pending.target_id).run();
      } else if (pending.action === 'update') {
        const item = safeJson(pending.payload_json, {});
        const result = await env.DB.prepare(
          `UPDATE collaborations SET video_id=?, platform=?, video_url=?, thumbnail_url=?, title=?, partner=?, category=?, date=?, role=?, description=?, tags_json=?, sort_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
        ).bind(item.video_id, item.platform, item.video_url, item.thumbnail_url, item.title, item.partner, item.category,
          item.date, item.role, item.description, JSON.stringify(item.tags || []), Number(item.sort_order || 0), pending.target_id).run();
        if (!(result.meta?.changes > 0)) throw new Error('collaboration_not_found');
      } else throw new Error('unsupported_request_action');
      await env.DB.prepare("UPDATE collaboration_requests SET status='approved', updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='processing'").bind(requestId).run();
      await audit(env, actor, 'COLLABORATION_REQUEST_APPROVED', { request_id: requestId, request_action: pending.action, target_id: pending.target_id || null });
      return json({ ok: true, status: 'approved' });
    } catch (error) {
      const failure = cleanText(error?.message || 'approval_failed', 250);
      const terminal = ["duplicate_video_exists", "collaboration_not_found", "collaboration_payload_mismatch", "thumbnail_no_longer_available", "invalid_collaboration_payload", "unsupported_request_action"].includes(failure);
      await env.DB.prepare(
        `UPDATE collaboration_requests SET status=?, reviewed_by=CASE WHEN ?='rejected' THEN reviewed_by ELSE NULL END,
         reviewer_name=CASE WHEN ?='rejected' THEN reviewer_name ELSE NULL END,
         reviewer_role=CASE WHEN ?='rejected' THEN reviewer_role ELSE NULL END,
         reviewed_at=CASE WHEN ?='rejected' THEN reviewed_at ELSE NULL END,
         failure_reason=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='processing'`
      ).bind(terminal ? 'rejected' : 'pending', terminal ? 'rejected' : 'pending', terminal ? 'rejected' : 'pending',
        terminal ? 'rejected' : 'pending', terminal ? 'rejected' : 'pending', failure, requestId).run();
      return json({ error: failure }, 409);
    }
  }

  if (path === '/v1/admin/team-members' && method === 'GET') {
    const members = await env.DB.prepare('SELECT user_id, username, last_role, last_seen, created_at FROM team_members ORDER BY last_seen DESC').all();
    const revoked = await env.DB.prepare('SELECT user_id, reason, revoked_by, revoked_at FROM access_revocations ORDER BY revoked_at DESC').all();
    return json({ items: members.results || [], revoked: revoked.results || [] });
  }
  if (path === '/v1/admin/team-members/record' && method === 'POST') {
    const body = await parseBody(request);
    await env.DB.prepare(
      `INSERT INTO team_members (user_id, username, last_role, last_seen) VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(user_id) DO UPDATE SET username=excluded.username, last_role=excluded.last_role, last_seen=CURRENT_TIMESTAMP`
    ).bind(cleanText(body?.user_id, 32), cleanText(body?.username, 100), cleanText(body?.role, 30)).run();
    return json({ ok: true });
  }
  const revokeMatch = path.match(/^\/v1\/admin\/team-members\/([^/]+)\/(revoke|restore)$/);
  if (revokeMatch && method === 'POST') {
    const userId = decodeURIComponent(revokeMatch[1]);
    const body = await parseBody(request);
    const actor = body?.actor || {};
    if (actor.role !== 'developer') return json({ error: 'developer_only' }, 403);
    if (revokeMatch[2] === 'revoke') {
      if (userId === String(actor.id)) return json({ error: 'cannot_revoke_current_developer' }, 400);
      await env.DB.prepare('INSERT INTO access_revocations (user_id, reason, revoked_by) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET reason=excluded.reason, revoked_by=excluded.revoked_by, revoked_at=CURRENT_TIMESTAMP')
        .bind(userId, cleanText(body?.reason, 300), cleanText(actor.id, 32)).run();
      await env.DB.prepare('DELETE FROM oauth_sessions WHERE user_id=?').bind(userId).run();
      await audit(env, actor, 'TEAM_ACCESS_REVOKED', { user_id: userId, reason: cleanText(body?.reason, 300) });
      return json({ ok: true, revoked: true });
    }
    await env.DB.prepare('DELETE FROM access_revocations WHERE user_id=?').bind(userId).run();
    await audit(env, actor, 'TEAM_ACCESS_RESTORED', { user_id: userId });
    return json({ ok: true, revoked: false });
  }
  const revokeCheck = path.match(/^\/v1\/admin\/access-revocations\/([^/]+)$/);
  if (revokeCheck && method === 'GET') {
    const row = await env.DB.prepare('SELECT user_id FROM access_revocations WHERE user_id=?').bind(decodeURIComponent(revokeCheck[1])).first();
    return json({ revoked: Boolean(row) });
  }

  if (path === "/v1/admin/museum-images" && method === "GET") {
    const result = await env.DB.prepare("SELECT * FROM museum_images ORDER BY sort_order ASC, created_at DESC").all();
    return json({ items: (result.results || []).map((row) => ({
      id: row.id, src: String(row.object_key || "").startsWith("https://") ? row.object_key : museumImageUrl(request, row.id), title: row.title, artist: row.artist,
      attribution: row.attribution, source_url: row.source_url, rights_note: row.rights_note,
      license: row.license_name, published: Boolean(row.published), created_at: row.created_at,
    })) });
  }
  if (path === "/v1/admin/museum-images" && method === "POST") {
    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function") return json({ error: "image_file_required" }, 400);
    const allowed = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"], ["image/gif", "gif"]]);
    const ext = allowed.get(file.type);
    if (!ext) return json({ error: "unsupported_image_type" }, 415);
    if (file.size > 4 * 1024 * 1024) return json({ error: "image_too_large_max_4mb" }, 413);
    if (form.get("rights_confirmed") !== "yes") return json({ error: "rights_confirmation_required" }, 400);
    if (!cleanText(form.get("title") || form.get("artist"), 180)) return json({ error: "image_title_or_artist_required" }, 400);
    if (cleanText(form.get("source_url"), 500) && !cleanHttpUrl(form.get("source_url"), 500)) return json({ error: "source_url_must_be_http_or_https" }, 400);
    const id = crypto.randomUUID();
    const objectKey = `app/static/uploads/museum/${id}.${ext}`;
    const bytes = await file.arrayBuffer();
    const head = new Uint8Array(bytes.slice(0, 12));
    const starts = (sig) => sig.every((value, index) => head[index] === value);
    const validImage = (file.type === "image/png" && starts([137,80,78,71,13,10,26,10])) ||
      (file.type === "image/jpeg" && starts([255,216,255])) ||
      (file.type === "image/gif" && String.fromCharCode(...head.slice(0,6)).startsWith("GIF8")) ||
      (file.type === "image/webp" && String.fromCharCode(...head.slice(0,4)) === "RIFF" && String.fromCharCode(...head.slice(8,12)) === "WEBP");
    if (!validImage) return json({ error: "image_content_does_not_match_file_type" }, 415);
    let imageSaved = false;
    try {
      imageSaved = await saveMuseumImageToGitHub(env, objectKey, bytes, file.type, `Add Secret Museum image ${id}`);
      await env.DB.prepare(
        `INSERT INTO museum_images (id, object_key, original_name, title, artist, attribution,
          source_url, rights_note, license_name, published, sort_order, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).bind(
        id, objectKey, cleanText(file.name, 180), cleanText(form.get("title"), 180),
        cleanText(form.get("artist"), 120), cleanText(form.get("attribution"), 240),
        cleanHttpUrl(form.get("source_url"), 500), cleanText(form.get("rights_note"), 800),
        cleanText(form.get("license_name") || "Permission granted", 100),
        Number(form.get("sort_order") || 0), cleanText(form.get("created_by"), 100)
      ).run();
    } catch (error) {
      if (imageSaved) { try { await deleteMuseumImageFromGitHub(env, objectKey); } catch (_) {} }
      throw error;
    }
    return json({ ok: true, id, src: museumImageUrl(request, id) });
  }
  const museumMatch = path.match(/^\/v1\/admin\/museum-images\/([^/]+)$/);
  if (museumMatch && method === "DELETE") {
    const id = decodeURIComponent(museumMatch[1]);
    const row = await env.DB.prepare("SELECT object_key FROM museum_images WHERE id=?").bind(id).first();
    if (!row) return json({ error: "not_found" }, 404);
    await env.DB.prepare("UPDATE museum_images SET published=0, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();
    try {
      if (!String(row.object_key || "").startsWith("https://")) await deleteMuseumImageFromGitHub(env, row.object_key);
    } catch (error) {
      console.warn("Museum image hidden but GitHub deletion failed", typeName(error));
      return json({ error: "image_hidden_but_storage_delete_failed" }, 502);
    }
    try {
      await env.DB.prepare("DELETE FROM museum_images WHERE id=?").bind(id).run();
    } catch (error) {
      console.warn("Museum image storage deleted but metadata cleanup failed", typeName(error));
      return json({ error: "image_deleted_but_metadata_cleanup_failed" }, 503);
    }
    return json({ ok: true });
  }
  if (museumMatch && method === "PATCH") {
    const id = decodeURIComponent(museumMatch[1]);
    const body = await parseBody(request);
    if (cleanText(body?.source_url, 500) && !cleanHttpUrl(body.source_url, 500)) return json({ error: "source_url_must_be_http_or_https" }, 400);
    const result = await env.DB.prepare(
      "UPDATE museum_images SET title=?, artist=?, attribution=?, source_url=?, rights_note=?, license_name=?, published=?, sort_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"
    ).bind(
      cleanText(body?.title, 180), cleanText(body?.artist, 120), cleanText(body?.attribution, 240),
      cleanHttpUrl(body?.source_url, 500), cleanText(body?.rights_note, 800), cleanText(body?.license_name, 100),
      body?.published === false ? 0 : 1, Number(body?.sort_order || 0), id
    ).run();
    if (!(result.meta?.changes > 0)) return json({ error: "not_found" }, 404);
    return json({ ok: true });
  }

  if (path === "/v1/admin/events" && method === "GET") {
    const result = await env.DB.prepare("SELECT id, title, description, status, vote_seconds, current_participant_id, vote_open_until, created_at FROM events ORDER BY created_at DESC LIMIT 30").all();
    const items = [];
    for (const row of result.results || []) items.push(await eventSnapshot(env, row.id));
    return json({ items });
  }
  if (path === "/v1/admin/events" && method === "POST") {
    const body = await parseBody(request);
    const id = crypto.randomUUID();
    const title = cleanText(body?.title, 180);
    if (!title) return json({ error: "event_title_required" }, 400);
    const voteSeconds = Math.max(5, Math.min(120, Number(body?.vote_seconds || 16)));
    await env.DB.prepare(
      "INSERT INTO events (id, title, description, vote_seconds, kick_broadcaster_user_id, created_by) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, title, cleanText(body?.description, 1200), voteSeconds, cleanText(body?.kick_broadcaster_user_id || env.KICK_BROADCASTER_USER_ID, 32), cleanText(body?.created_by, 100)).run();
    return json({ ok: true, id });
  }
  const eventParticipantsMatch = path.match(/^\/v1\/admin\/events\/([^/]+)\/participants$/);
  if (eventParticipantsMatch && method === "POST") {
    const eventId = decodeURIComponent(eventParticipantsMatch[1]);
    const body = await parseBody(request);
    const name = cleanText(body?.display_name, 120);
    if (!name) return json({ error: "participant_name_required" }, 400);
    const eventExists = await env.DB.prepare("SELECT id FROM events WHERE id=?").bind(eventId).first();
    if (!eventExists) return json({ error: "event_not_found" }, 404);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM event_participants WHERE event_id=?").bind(eventId).first();
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO event_participants (id, event_id, display_name, category, avatar_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, eventId, name, cleanText(body?.category, 80), cleanText(body?.avatar_url, 500), Number(body?.sort_order ?? count?.n ?? 0)).run();
    return json({ ok: true, id });
  }
  const eventActionMatch = path.match(/^\/v1\/admin\/events\/([^/]+)\/action$/);
  if (eventActionMatch && method === "POST") {
    const eventId = decodeURIComponent(eventActionMatch[1]);
    const body = await parseBody(request);
    const action = cleanText(body?.action, 40);
    const event = await env.DB.prepare("SELECT * FROM events WHERE id=?").bind(eventId).first();
    if (!event) return json({ error: "event_not_found" }, 404);
    let result = null;
    if (action === "start") {
      result = await env.DB.prepare(
        `UPDATE events SET status='live', started_at=COALESCE(started_at,CURRENT_TIMESTAMP), updated_at=CURRENT_TIMESTAMP
         WHERE id=? AND NOT EXISTS (SELECT 1 FROM events WHERE id<>? AND status IN ('live','paused'))`
      ).bind(eventId, eventId).run();
      if (!(result.meta?.changes > 0)) return json({ error: "another_event_is_already_active" }, 409);
    } else if (action === "pause") {
      result = await env.DB.prepare("UPDATE events SET status='paused', vote_open_until=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(eventId).run();
    } else if (action === "resume") {
      result = await env.DB.prepare(
        `UPDATE events SET status='live', updated_at=CURRENT_TIMESTAMP
         WHERE id=? AND NOT EXISTS (SELECT 1 FROM events WHERE id<>? AND status IN ('live','paused'))`
      ).bind(eventId, eventId).run();
      if (!(result.meta?.changes > 0)) return json({ error: "another_event_is_already_active" }, 409);
    } else if (action === "end") {
      result = await env.DB.prepare("UPDATE events SET status='completed', vote_open_until=NULL, ended_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(eventId).run();
    } else if (action === "show_participant") {
      const participantId = cleanText(body?.participant_id, 80);
      const p = await env.DB.prepare("SELECT id FROM event_participants WHERE id=? AND event_id=?").bind(participantId, eventId).first();
      if (!p) return json({ error: "participant_not_found" }, 404);
      await env.DB.batch([
        env.DB.prepare("UPDATE event_participants SET status='completed' WHERE event_id=? AND id=? AND status='performing'").bind(eventId, event.current_participant_id || ""),
        env.DB.prepare("UPDATE event_participants SET status='performing' WHERE event_id=? AND id=?").bind(eventId, participantId),
        env.DB.prepare("UPDATE events SET current_participant_id=?, vote_open_until=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(participantId, eventId),
      ]);
    } else if (action === "open_vote") {
      if (event.status !== "live" || !event.current_participant_id) return json({ error: "event_or_performer_not_live" }, 409);
      const seconds = Math.max(5, Math.min(120, Number(body?.seconds || event.vote_seconds || 16)));
      result = await env.DB.prepare("UPDATE events SET vote_open_until=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(Date.now() + seconds * 1000, eventId).run();
    } else if (action === "close_vote") {
      result = await env.DB.prepare("UPDATE events SET vote_open_until=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(eventId).run();
    } else if (action === "next" || action === "skip") {
      const currentId = event.current_participant_id || "";
      const next = await env.DB.prepare(
        `SELECT id FROM event_participants WHERE event_id=? AND id<>? AND status='waiting'
         ORDER BY sort_order ASC, created_at ASC LIMIT 1`
      ).bind(eventId, currentId).first();
      await env.DB.batch([
        env.DB.prepare("UPDATE event_participants SET status=? WHERE id=? AND event_id=?").bind(action === "skip" ? "skipped" : "completed", currentId, eventId),
        env.DB.prepare("UPDATE event_participants SET status='performing' WHERE id=? AND event_id=?").bind(next?.id || "", eventId),
        env.DB.prepare("UPDATE events SET current_participant_id=?, vote_open_until=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(next?.id || null, eventId),
      ]);
    } else {
      return json({ error: "unsupported_action" }, 400);
    }
    return json({ ok: true, event: await eventSnapshot(env, eventId) });
  }

  if (method === "POST" && path === "/v1/admin/audit-logs/record") {
    const body = await parseBody(request);
    const actor = body?.actor || {};
    const action = cleanText(body?.action || "ADMIN_ACTION_ATTEMPT", 100);
    const details = body?.details && typeof body.details === "object" ? body.details : {};
    const saved = await audit(env, actor, action, details);
    return saved ? json({ ok: true }) : json({ error: "audit_write_failed" }, 500);
  }
  if (method === "GET" && path === "/v1/admin/audit-logs") {
    const clauses = [];
    const values = [];
    const sinceHours = Number(url.searchParams.get("since_hours") || 0);
    const from = cleanText(url.searchParams.get("from_ts"), 19);
    const to = cleanText(url.searchParams.get("to_ts"), 19);
    const user = cleanText(url.searchParams.get("user"), 100);
    const action = cleanText(url.searchParams.get("action"), 100);
    const query = cleanText(url.searchParams.get("q"), 160);
    if (sinceHours > 0) { clauses.push("datetime(created_at) >= datetime('now', ?)"); values.push(`-${Math.min(sinceHours, 8760)} hours`); }
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(from)) { clauses.push("datetime(created_at) >= datetime(?)"); values.push(from); }
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(to)) { clauses.push("datetime(created_at) < datetime(?)"); values.push(to); }
    if (user) { clauses.push("(actor_name LIKE ? OR actor_id LIKE ?)"); values.push(`%${user}%`, `%${user}%`); }
    if (action) { clauses.push("(action LIKE ? OR details_json LIKE ?)"); values.push(`%${action}%`, `%${action}%`); }
    if (query) { clauses.push("(details_json LIKE ? OR action LIKE ? OR actor_name LIKE ?)"); values.push(`%${query}%`, `%${query}%`, `%${query}%`); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const result = await env.DB.prepare(`SELECT * FROM audit_logs ${where} ORDER BY created_at DESC`).bind(...values).all();
    return json({ items: result.results || [] });
  }
  if (method === "POST" && path === "/v1/admin/kick/subscribe") {
    const body = await parseBody(request);
    try {
      const result = await subscribeKickEvents(env);
      await audit(env, body?.actor, "KICK_WEBHOOK_SUBSCRIPTION", { ok: Boolean(result.ok), status: result.status || null, error: result.error || null });
      return json(result, result.ok ? 200 : 502);
    } catch (error) {
      await audit(env, body?.actor, "KICK_WEBHOOK_SUBSCRIPTION", { ok: false, error: "request_failed" });
      throw error;
    }
  }

  return json({ error: "not_found" }, 404);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error("Worker request failed", error);
      return json({ error: "internal_error", message: env.ENVIRONMENT === "development" ? String(error?.message || error) : "Unexpected server error" }, 500);
    }
  },
};
