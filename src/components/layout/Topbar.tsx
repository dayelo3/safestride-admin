import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, LogOut, Search, X } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useSearch } from "../../lib/SearchContext";
import { signOutAdmin } from "../../lib/auth";


type Status = "checking" | "live" | "offline";

const STATUS_LABEL: Record<Status, string> = {
  checking: "CHECKING",
  live: "SYSTEM LIVE",
  offline: "OFFLINE",
};


const handleSignOut = () => signOutAdmin();

function Topbar() {
  const [status, setStatus] = useState<Status>("checking");
  const [name, setName] = useState("");
  const [role, setRole] = useState("System Admin");
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { query, setQuery } = useSearch();

  // SYSTEM STATUS: ping Supabase every 30s and on connection changes
  useEffect(() => {
    if (!supabase) {
      setStatus("offline");
      return;
    }
    const client = supabase;
    let cancelled = false;

    const check = async () => {
      if (!navigator.onLine) return setStatus("offline");
      const { error } = await client.rpc("is_admin");
      if (!cancelled) setStatus(error ? "offline" : "live");
    };

    const goOffline = () => setStatus("offline");

    check();
    const id = setInterval(check, 30000);
    window.addEventListener("online", check);
    window.addEventListener("offline", goOffline);

    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // PROFILE: load the signed-in admin
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;

    (async () => {
      const { data } = await client.auth.getUser();
      const user = data.user;
      if (!user) return;

      const { data: profile } = await client
        .from("profiles") // adjust table/columns to your schema
        .select("full_name, role")
        .eq("id", user.id)
        .maybeSingle();

      setName(
        profile?.full_name ?? user.user_metadata?.full_name ?? user.email ?? "Admin"
      );
      if (profile?.role) setRole(profile.role);
    })();
  }, []);

  // close dropdown on outside click or Escape
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  const handleSignOut = async () => {
    await supabase?.auth.signOut();
  };

  return (
    <header className="topbar">
      <div className="search">
        <Search size={18} />
        <input
          type="text"
          placeholder="Search reviews by ID, rating or date..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
        {query && (
          <button
            className="search-clear"
            onClick={() => setQuery("")}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="topbar-right">
        <div
          className={`system-status ${status}`}
          title={status === "offline" ? "Can't reach the database" : "Connected"}
        >
          <span></span>
          {STATUS_LABEL[status]}
        </div>

        <button className="icon-button">
          <Bell size={18} />
        </button>

        <div className="admin-menu" ref={menuRef}>
          <button
            className="admin-profile"
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
          >
            <div>
              <strong>{name || "…"}</strong>
              <small>{role}</small>
            </div>

            <div className="admin-avatar">{initials || "?"}</div>

            <ChevronDown size={16} />
          </button>

          {open && (
            <div className="admin-dropdown" role="menu">
              <button role="menuitem" onClick={handleSignOut}>
                <LogOut size={16} /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default Topbar;