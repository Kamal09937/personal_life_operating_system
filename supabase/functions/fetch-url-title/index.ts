// Fetches a URL and returns a title that names the media type (Video, Music,
// Image, Page) plus the content's name. Validates the user-supplied URL to
// prevent SSRF before fetching.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const MAX_BYTES = 512 * 1024; // read at most 512 KB
const TIMEOUT_MS = 8000;

const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'vimeo.com', 'dailymotion.com', 'dai.ly', 'tiktok.com', 'twitch.tv', 'bilibili.com', 'rumble.com'];
const MUSIC_HOSTS = ['spotify.com', 'soundcloud.com', 'music.apple.com', 'deezer.com'];
const VIDEO_EXTS = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v'];
const MUSIC_EXTS = ['.mp3', '.wav', '.flac', '.m4a', '.ogg'];
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp'];

const FRIENDLY_NAMES: Record<string, string> = {
  'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'vimeo.com': 'Vimeo',
  'dailymotion.com': 'Dailymotion', 'dai.ly': 'Dailymotion', 'tiktok.com': 'TikTok',
  'twitch.tv': 'Twitch', 'bilibili.com': 'Bilibili', 'rumble.com': 'Rumble',
  'spotify.com': 'Spotify', 'soundcloud.com': 'SoundCloud',
};

function hostMatches(host: string, list: string[]): boolean {
  return list.some((h) => host === h || host.endsWith('.' + h));
}

function detectMediaType(url: URL, contentType: string): 'Video' | 'Music' | 'Image' | 'Page' {
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.toLowerCase();
  if (hostMatches(host, VIDEO_HOSTS)) return 'Video';
  if (hostMatches(host, MUSIC_HOSTS)) return 'Music';
  if (VIDEO_EXTS.some((e) => path.endsWith(e))) return 'Video';
  if (MUSIC_EXTS.some((e) => path.endsWith(e))) return 'Music';
  if (IMAGE_EXTS.some((e) => path.endsWith(e))) return 'Image';
  if (contentType.startsWith('video/')) return 'Video';
  if (contentType.startsWith('audio/')) return 'Music';
  if (contentType.startsWith('image/')) return 'Image';
  return 'Page';
}

function fileNameFromPath(pathname: string): string | null {
  const raw = pathname.split('/').filter(Boolean).pop();
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    const dot = decoded.lastIndexOf('.');
    return (dot > 0 ? decoded.slice(0, dot) : decoded).replace(/[-_]+/g, ' ').trim() || null;
  } catch {
    return null;
  }
}

function isPrivateIp(host: string): boolean {
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^::1$/.test(host) ||
    /^fc00:/i.test(host) ||
    /^fd/i.test(host)
  );
}

function extractTitle(html: string): string | null {
  const ogMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']*)["']/i)
    ?? html.match(/<meta\s+content=["']([^"']*)["']\s+property=["']og:title["']/i);
  if (ogMatch?.[1]) return ogMatch[1].trim();
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) return titleMatch[1].trim();
  return null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function friendlySiteName(url: URL): string | null {
  return FRIENDLY_NAMES[url.hostname.replace(/^www\./, '')] ?? null;
}

function buildTitle(mediaType: string, name: string | null, url: URL): string | null {
  if (!name) return null;
  const clean = decodeEntities(name).replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!clean) return null;
  if (mediaType === 'Page') return clean;
  // Prefer the platform's own name from the URL (e.g. YouTube), fall back to the generic type
  const typeLabel = friendlySiteName(url) ?? mediaType;
  return `${typeLabel} — ${clean}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => null);
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) {
      return new Response(JSON.stringify({ error: 'Missing url' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid url' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return new Response(JSON.stringify({ error: 'Only http/https supported' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (isPrivateIp(parsed.hostname)) {
      return new Response(JSON.stringify({ error: 'Blocked host' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetch(parsed.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LifeOSBot/1.0)' },
      });

      // Re-validate after redirects — a permitted host may have redirected internally
      const finalUrl = new URL(res.url);
      if (isPrivateIp(finalUrl.hostname)) {
        return new Response(JSON.stringify({ error: 'Blocked host' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      if (!res.ok) {
        return new Response(JSON.stringify({ error: `Fetch failed (${res.status})` }), { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      const mediaType = detectMediaType(finalUrl, contentType);

      // Non-HTML content (direct video/audio/image files): name from the file itself
      if (!contentType.includes('html')) {
        const name = fileNameFromPath(finalUrl.pathname)
          ?? friendlySiteName(finalUrl)
          ?? finalUrl.hostname.replace(/^www\./, '');
        const title = buildTitle(mediaType, name, finalUrl);
        if (!title) {
          return new Response(JSON.stringify({ error: 'No title found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ title, mediaType }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // HTML content: read a bounded chunk and extract the page title
      const reader = res.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder();
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.byteLength;
          html += decoder.decode(value, { stream: true });
          if (received > MAX_BYTES) {
            controller.abort();
            break;
          }
        }
      }

      let pageTitle = extractTitle(html);
      if (!pageTitle && mediaType !== 'Page') pageTitle = fileNameFromPath(finalUrl.pathname);
      if (!pageTitle) pageTitle = friendlySiteName(finalUrl);

      const title = buildTitle(mediaType, pageTitle, finalUrl);
      if (!title) {
        return new Response(JSON.stringify({ error: 'No title found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      return new Response(JSON.stringify({ title, mediaType }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    // Generic error only — detail stays in logs
    console.error('fetch-url-title failed:', err instanceof Error ? err.message : err);
    return new Response(JSON.stringify({ error: 'Could not fetch title' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
