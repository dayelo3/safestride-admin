import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import ReviewMarksMap from "./ReviewMarksMap";
import { useSearch } from "../../lib/SearchContext";

type PendingReview = {
  id: string;
  safety_rating: number | null;
  cleanliness_rating: number | null;
  terrain_rating: number | null;
  created_at: string | null;
};

type Tab = "marked" | "unmarked";

type PendingReviewsProps = {
  onDecided?: () => void;
};

const panelStyle: React.CSSProperties = {
  background: "#14161a",
  border: "1px solid #272a30",
  borderRadius: "12px",
  padding: "20px",
  color: "#f4f4f5",
};

const btnStyle: React.CSSProperties = {
  border: "1px solid #2f3540",
  borderRadius: "6px",
  padding: "4px 10px",
  fontSize: "11px",
  fontWeight: 600,
  cursor: "pointer",
  background: "#1f232b",
  color: "#e4e4e7",
};

const PAGE_SIZE = 10;

function PendingReviews({ onDecided }: PendingReviewsProps) {
  const [tab, setTab] = useState<Tab>("marked");
  const [counts, setCounts] = useState({ marked: 0, unmarked: 0 });
  const [reviews, setReviews] = useState<PendingReview[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const { query } = useSearch();

  // Ignore answers that arrive after the admin switched tabs
  const requestRef = useRef(0);

  const loadCounts = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("get_pending_review_counts");
    if (error) {
      setError(error.message);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      setCounts({
        marked: Number(row.marked) || 0,
        unmarked: Number(row.unmarked) || 0,
      });
    }
  };

  const load = async (which: Tab, from: number) => {
    if (!supabase) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    const { data, error } = await supabase.rpc("get_pending_reviews", {
      p_marked: which === "marked",
      p_limit: PAGE_SIZE,
      p_offset: from,
    });

    if (requestId !== requestRef.current) return;

    if (error) {
      setError(error.message);
    } else {
      const rows = (data ?? []) as (PendingReview & { total_count: number })[];
      setReviews((prev) => (from === 0 ? rows : [...prev, ...rows]));
      setTotal(rows.length > 0 ? Number(rows[0].total_count) : 0);
    }
    setLoading(false);
  };

  // Load the counts once, and reload the list whenever the tab changes
  useEffect(() => {
    loadCounts();
  }, []);

  useEffect(() => {
    setReviews([]);
    setTotal(0);
    setOpenId(null);
    load(tab, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const decide = async (id: string, status: "approved" | "rejected") => {
    if (!supabase) return;

    setBusyId(id);
    setError(null);

    const { data, error } = await supabase
      .from("reviews")
      .update({ status })
      .eq("id", id)
      .select("id");

    setBusyId(null);

    if (error) {
      setError(error.message);
      return;
    }

    // RLS blocks silently: no error, but no row comes back
    if (!data || data.length === 0) {
      setError("Not allowed to change this review. Check the admin policy.");
      return;
    }

    setReviews((prev) => prev.filter((r) => r.id !== id));
    setTotal((t) => t - 1);
    setCounts((c) => ({ ...c, [tab]: Math.max(0, c[tab] - 1) }));
    onDecided?.();
  };

  // Every word typed must match somewhere in the row (id, ratings, or date)
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const visible =
    terms.length === 0
      ? reviews
      : reviews.filter((r) => {
          const date = r.created_at
            ? new Date(r.created_at).toLocaleDateString()
            : "";
          const haystack = `${r.id} safety ${r.safety_rating ?? ""} clean ${
            r.cleanliness_rating ?? ""
          } terrain ${r.terrain_rating ?? ""} ${date}`.toLowerCase();
          return terms.every((t) => haystack.includes(t));
        });

  const tabStyle = (active: boolean): React.CSSProperties => ({
    ...btnStyle,
    padding: "6px 12px",
    fontSize: "12px",
    background: active ? "#f97316" : "#1f232b",
    color: active ? "#fff" : "#a1a1aa",
  });

  return (
    <div style={panelStyle}>
      <h2 style={{ margin: "0 0 12px", fontSize: "16px", fontWeight: 600 }}>
        Pending Reviews
      </h2>

      {/* TABS */}
      <div style={{ display: "flex", gap: "6px", marginBottom: "12px" }}>
        <button style={tabStyle(tab === "marked")} onClick={() => setTab("marked")}>
          Marked ({counts.marked})
        </button>
        <button
          style={tabStyle(tab === "unmarked")}
          onClick={() => setTab("unmarked")}
        >
          Unmarked ({counts.unmarked})
        </button>
      </div>

      {tab === "unmarked" && (
        <p style={{ margin: "0 0 10px", fontSize: "12px", color: "#9ca3af" }}>
          These reviews have no marked stretches yet. Users can still add marks
          from History, and the review moves to Marked when they do.
        </p>
      )}

      {loading && reviews.length === 0 && (
        <p style={{ margin: 0, fontSize: "13px", color: "#9ca3af" }}>Loading...</p>
      )}

      {error && (
        <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#fca5a5" }}>
          {error}
        </p>
      )}

      {!loading && total === 0 && !error && (
        <p style={{ margin: 0, fontSize: "13px", color: "#71717a" }}>
          Nothing waiting in this tab.
        </p>
      )}

      {terms.length > 0 && reviews.length > 0 && visible.length === 0 && (
        <p style={{ margin: 0, fontSize: "13px", color: "#71717a" }}>
          No loaded reviews match "{query.trim()}".
        </p>
      )}

      {terms.length > 0 && reviews.length < total && (
        <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#9ca3af" }}>
          Searching the {reviews.length} reviews loaded so far. Use "Load more" to
          search the rest.
        </p>
      )}

      {visible.map((r) => (
        <div
          key={r.id}
          style={{
            padding: "8px 0",
            borderBottom: "1px solid #272a30",
            fontSize: "13px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div>
              <div>
                Review{" "}
                <span style={{ fontFamily: "monospace", fontSize: "12px" }}>
                  {r.id}
                </span>
                {r.created_at && (
                  <small style={{ color: "#9ca3af", marginLeft: "8px" }}>
                    {new Date(r.created_at).toLocaleDateString()}
                  </small>
                )}
              </div>
              <div style={{ fontSize: "12px", color: "#9ca3af" }}>
                Safety {r.safety_rating ?? "–"} · Clean {r.cleanliness_rating ?? "–"} ·
                Terrain {r.terrain_rating ?? "–"}
              </div>
            </div>

            <div style={{ display: "flex", gap: "6px" }}>
              {tab === "marked" && (
                <button
                  onClick={() => setOpenId(openId === r.id ? null : r.id)}
                  style={btnStyle}
                >
                  {openId === r.id ? "Show less" : "Show more"}
                </button>
              )}
              <button
                disabled={busyId === r.id}
                onClick={() => decide(r.id, "approved")}
                style={{ ...btnStyle, color: "#86efac" }}
              >
                Approve
              </button>
              <button
                disabled={busyId === r.id}
                onClick={() => decide(r.id, "rejected")}
                style={{ ...btnStyle, color: "#f87171" }}
              >
                Reject
              </button>
            </div>
          </div>

          {tab === "marked" && openId === r.id && (
            <ReviewMarksMap reviewId={r.id} />
          )}
        </div>
      ))}

      {reviews.length < total && (
        <button
          onClick={() => load(tab, reviews.length)}
          disabled={loading}
          style={{ ...btnStyle, marginTop: "12px", width: "100%", padding: "8px" }}
        >
          {loading
            ? "Loading..."
            : `Load more reviews (${total - reviews.length} left)`}
        </button>
      )}
    </div>
  );
}

export default PendingReviews;