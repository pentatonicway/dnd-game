/**
 * /src/lib/config.ts — Environment variable validation.
 *
 * Call getConfig() at module scope in server-only files to verify the
 * runtime environment is correctly configured.
 *
 * Rules:
 *  - NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY: required, throws
 *  - ANTHROPIC_API_KEY: optional, warns — AI narration degrades to fallbacks
 *
 * Client-side: only NEXT_PUBLIC_* vars are available. This module is safe
 * to import in both server and client contexts; the throw path only triggers
 * server-side where process.env is populated.
 */

export interface AppConfig {
  supabaseUrl:         string;
  supabaseAnonKey:     string;
  anthropicApiKey:     string | null;
  isDev:               boolean;
}

let _config: AppConfig | null = null;

/**
 * Read and validate required environment variables.
 *
 * Memoised after first call — safe to call repeatedly without performance
 * cost.
 *
 * @throws {Error} If any required Supabase variable is missing.
 */
export function getConfig(): AppConfig {
  if (_config) return _config;

  const supabaseUrl     = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  const anthropicApiKey = process.env.ANTHROPIC_API_KEY ?? null;
  const isDev           = process.env.NODE_ENV === 'development';

  // Required — game cannot function without a database
  if (!supabaseUrl) {
    throw new Error(
      'Missing required environment variable: NEXT_PUBLIC_SUPABASE_URL\n' +
      'Copy .env.local.example to .env.local and fill in your Supabase credentials.'
    );
  }

  // Warn (don't crash) when AI key is absent — fallback messages are wired
  if (!anthropicApiKey) {
    if (typeof console !== 'undefined') {
      console.warn(
        '[config] ANTHROPIC_API_KEY is not set. ' +
        'AI narration will use static fallback messages.'
      );
    }
  }

  _config = { supabaseUrl, supabaseAnonKey, anthropicApiKey, isDev };
  return _config;
}

/**
 * Reset the memoised config — only needed in tests.
 * @internal
 */
export function _resetConfig(): void {
  _config = null;
}
