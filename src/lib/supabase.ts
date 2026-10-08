import { createClient } from '@supabase/supabase-js';

const directUrl = import.meta.env.VITE_SUPABASE_URL as string;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

// In the Bolt preview (dev server), route Supabase requests through a
// same-origin Vite proxy to avoid browser-level "Failed to fetch" errors
// caused by the preview iframe blocking cross-origin requests.
// In production builds, use the direct Supabase URL.
const useProxy = import.meta.env.DEV && directUrl;
const supabaseUrl = directUrl || 'http://localhost';

// When the proxy is active, rewrite the Supabase URL host to the
// same-origin proxy path so the browser makes same-origin requests.
const proxyFetch = useProxy
  ? (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const proxied = url.replace(supabaseUrl, '/supabase-api');
      return fetch(proxied, init);
    }
  : undefined;

export const supabase = createClient(supabaseUrl, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  global: proxyFetch ? { fetch: proxyFetch } : undefined,
});
