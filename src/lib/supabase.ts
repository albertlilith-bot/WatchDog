import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function createWatchdogClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}
