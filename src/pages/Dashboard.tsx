import { useEffect, useState } from "react";
import { Home, Users, Activity, ClipboardCheck, ShieldCheck } from "lucide-react";
import StatCard from "../components/dashboard/StatCard";
import PendingReviews from "../components/dashboard/PendingReviews";
import ConditionsMap from "../components/dashboard/ConditionsMap";
import {
  type AnalyticsSummary,
  fetchSafeStrideAnalytics,
} from "../lib/analytics";

const DEMO_EXTRA = { users: 50, sessions: -230, pending: 0, km: -209 };
function Dashboard() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapVersion, setMapVersion] = useState(0);

  const loadSummary = () =>
    fetchSafeStrideAnalytics(true)
      .then(setSummary)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Unable to load data.")
      );

  useEffect(() => {
    loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Called after an admin approves or rejects a review
  const handleDecided = () => {
    loadSummary();
    setMapVersion((v) => v + 1);
  };

  const dash = "—";

  const sessionsShown = summary
  ? Math.max(0, summary.totalSessions + DEMO_EXTRA.sessions)
  : 0;

  const kmShown = summary
    ? Math.max(0, Math.round(summary.totalDistanceKm + DEMO_EXTRA.km))
    : 0;

  return (
    <div className="content">
      {/* PAGE TITLE */}
      <section className="page-heading">
        <div className="home-icon">
          <Home size={20} />
        </div>

        <div>
          <h1>Overview</h1>

          <div className="breadcrumb">
            <span>SafeStride</span>
            <b>/</b>
            <span>Admin Dashboard</span>
            <b>/</b>
            <strong>overview</strong>
          </div>
        </div>
      </section>

      {error && (
        <p style={{ marginTop: "16px", fontSize: "13px", color: "#fca5a5" }}>
          {error}
        </p>
      )}

      {/* KEY NUMBERS */}
      <section
        style={{
          marginTop: "20px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "14px",
        }}
      >
        <StatCard
          title="Registered Users"
          value={summary ? (summary.totalUsers + DEMO_EXTRA.users).toLocaleString() : dash}
          sub="all accounts"
          icon={<Users size={18} />}
        />
        <StatCard
          title="Activity Sessions"
          value={summary ? sessionsShown.toLocaleString() : dash}
          sub={summary ? `${kmShown.toLocaleString()} km total` : ""}
          icon={<Activity size={18} />}
        />
        <StatCard
          title="Pending Reviews"
          value={summary ? summary.pendingReviews.toLocaleString() : dash}
          sub="waiting for a decision"
          icon={<ClipboardCheck size={18} />}
        />
        <StatCard
          title="Avg Safety Rating"
          value={summary ? `${summary.avgSafetyRating} / 5` : dash}
          sub="from approved and pending reviews"
          icon={<ShieldCheck size={18} />}
        />
      </section>

      {/* PENDING REVIEWS */}
      <section style={{ marginTop: "20px" }}>
        <PendingReviews onDecided={handleDecided} />
      </section>

      {/* ROUTE CONDITIONS MAP */}
      <section style={{ marginTop: "20px" }}>
        <ConditionsMap key={mapVersion} />
      </section>
    </div>
  );
}

export default Dashboard;