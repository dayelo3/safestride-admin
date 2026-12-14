import { supabase } from "./supabaseClient";

export async function signOutAdmin() {
  if (!supabase) return;
  try {
    // must run before signOut, while the session still exists
    await supabase.rpc("log_auth_event", { p_action: "admin_signed_out" });
  } catch {
    // never block signing out because logging failed
  }
  await supabase.auth.signOut();
}