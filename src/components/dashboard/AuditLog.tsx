import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";


type AuditEntry = {
  id: number;
  created_at: string;
  actor_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
};

const panelStyle: React.CSSProperties = {
  background: "#14161a",
  border: "1px solid #272a30",
  borderRadius: "12px",
  padding: "20px",
  color: "#f4f4f5",
};

const ACTIONS: Record<string, { label: string; color: string }> = {
  review_approved: { label: "Approved review", color: "#86efac" },
  review_rejected: { label: "Rejected review", color: "#f87171" },
  admin_signed_in: { label: "Signed in", color: "#93c5fd" },
  admin_signed_out: { label: "Signed out", color: "#a1a1aa" },
};

const STEP = 10;

function AuditLog() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [limit, setLimit] = useState(STEP);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id, created_at, actor_email, action, target_type, target_id, details")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (cancelled) return;
      if (error) setError(error.message);
      else {
        setError(null);
        setEntries((data ?? []) as AuditEntry[]);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [limit]);

  return (
    <div style={panelStyle}>
      <h2 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 600 }}>
        Audit Log
      </h2>
      <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#9ca3af" }}>
        Admin decisions, recorded by the database. Entries can't be edited here.
      </p>

      {error && (
        <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#fca5a5" }}>
          {error}
        </p>
      )}

      {loading && entries.length === 0 && (
        <p style={{ margin: 0, fontSize: "13px", color: "#9ca3af" }}>Loading...</p>
      )}

      {!loading && entries.length === 0 && !error && (
        <p style={{ margin: 0, fontSize: "13px", color: "#71717a" }}>
          No admin activity recorded yet.
        </p>
      )}

      {entries.map((e) => {
        const meta = ACTIONS[e.action] ?? { label: e.action, color: "#e4e4e7" };
        return (
          <div
            key={e.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "12px",
              padding: "8px 0",
              borderBottom: "1px solid #272a30",
              fontSize: "13px",
            }}
          >
            <div>
              <span style={{ color: meta.color, fontWeight: 600 }}>{meta.label}</span>{" "}
              <span style={{ fontFamily: "monospace", fontSize: "12px" }}>
                {e.target_id ? e.target_id.slice(0, 8) : ""}
              </span>
              <div style={{ fontSize: "12px", color: "#9ca3af" }}>
                by {e.actor_email ?? "system"}
              </div>
            </div>
            <small style={{ color: "#9ca3af", whiteSpace: "nowrap" }}>
              {new Date(e.created_at).toLocaleString()}
            </small>
          </div>
        );
      })}

      {entries.length >= limit && (
        <button
          onClick={() => setLimit((l) => l + STEP)}
          disabled={loading}
          style={{
            marginTop: "12px",
            width: "100%",
            padding: "8px",
            border: "1px solid #2f3540",
            borderRadius: "6px",
            background: "#1f232b",
            color: "#e4e4e7",
            fontSize: "11px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {loading ? "Loading..." : "Show older entries"}
        </button>
      )}
    </div>
  );
}

export default AuditLog;