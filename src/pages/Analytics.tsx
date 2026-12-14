import React, { useEffect, useState } from 'react';
import { type AnalyticsSummary, fetchSafeStrideAnalytics } from '../lib/analytics';

const panelStyle: React.CSSProperties = {
  background: '#14161a',
  border: '1px solid #272a30',
  borderRadius: '12px',
  padding: '20px',
  color: '#f4f4f5',
};

const cardStyle: React.CSSProperties = {
  background: '#1a1d24',
  border: '1px solid #2b2f38',
  borderRadius: '10px',
  padding: '16px',
};

export const AnalyticsView: React.FC = () => {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [excludeSamples, setExcludeSamples] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetchSafeStrideAnalytics(excludeSamples)
      .then((data) => {
        if (isMounted) setSummary(data);
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setError(
            err instanceof Error ? err.message : 'Unable to load analytics data.'
          );
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [excludeSamples]);

  return (
    <div style={panelStyle}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          paddingBottom: '14px',
          marginBottom: '18px',
          borderBottom: '1px solid #272a30',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
            SafeStride Database Analytics
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#9ca3af' }}>
            Live summary from safestride-sg (users, saved routes, sessions, and reviews)
          </p>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '12px',
            color: '#d4d4d8',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={excludeSamples}
            onChange={(e) => setExcludeSamples(e.target.checked)}
          />
          Exclude sample records
        </label>
      </div>

      {loading && (
        <div style={{ fontSize: '13px', color: '#9ca3af' }}>
          Loading analytics from Supabase...
        </div>
      )}

      {error && (
        <div
          style={{
            background: 'rgba(127, 29, 29, 0.35)',
            border: '1px solid rgba(248, 113, 113, 0.45)',
            borderRadius: '8px',
            padding: '10px 12px',
            fontSize: '12px',
            color: '#fca5a5',
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && summary && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '14px',
              marginBottom: '16px',
            }}
          >
            <MetricBox
              label="REGISTERED USERS"
              value={summary.totalUsers.toLocaleString()}
              sub="users table"
            />
            <MetricBox
              label="SAVED ROUTES"
              value={summary.totalSavedRoutes.toLocaleString()}
              sub={`${summary.totalRouteUses.toLocaleString()} total uses`}
            />
            <MetricBox
              label="TOTAL DISTANCE"
              value={`${summary.totalDistanceKm.toLocaleString()} km`}
              sub={`${summary.totalSessions.toLocaleString()} sessions · ${summary.totalCalories.toLocaleString()} kcal`}
            />
            <MetricBox
              label="AVG SAFETY RATING"
              value={`${summary.avgSafetyRating} / 5`}
              sub={`Clean ${summary.avgCleanlinessRating} · Terrain ${summary.avgTerrainRating} · Pending ${summary.pendingReviews}`}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '14px',
            }}
          >
            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 600 }}>
                Top Saved Routes
              </h3>
              {summary.topRoutes.length === 0 ? (
                <p style={{ margin: 0, fontSize: '12px', color: '#71717a' }}>
                  No saved routes available.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {summary.topRoutes.map((route) => (
                    <div
                      key={route.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingBottom: '8px',
                        borderBottom: '1px solid #272a30',
                        fontSize: '13px',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 500 }}>
                          {route.name || `Route #${route.id}`}
                        </div>
                        <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                          {(route.activity_type || 'N/A').toUpperCase()} ·{' '}
                          {route.distance_km ?? 0} km
                        </div>
                      </div>
                      <span
                        style={{
                          background: 'rgba(249, 115, 22, 0.16)',
                          color: '#fb923c',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 600,
                        }}
                      >
                        {route.times_used ?? 0} uses
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={cardStyle}>
              <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 600 }}>
                Sessions by Activity Type
              </h3>
              {summary.activityBreakdown.length === 0 ? (
                <p style={{ margin: 0, fontSize: '12px', color: '#71717a' }}>
                  No activity sessions available.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {summary.activityBreakdown.map((item) => (
                    <div
                      key={item.activity_type}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingBottom: '8px',
                        borderBottom: '1px solid #272a30',
                        fontSize: '13px',
                      }}
                    >
                      <span style={{ fontWeight: 500, textTransform: 'capitalize' }}>
                        {item.activity_type}
                      </span>
                      <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                        {item.count} sessions · {item.distance_km} km
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const MetricBox: React.FC<{
  label: string;
  value: string;
  sub?: string;
}> = ({ label, value, sub }) => (
  <div style={cardStyle}>
    <div
      style={{
        fontSize: '11px',
        letterSpacing: '0.05em',
        color: '#9ca3af',
        fontWeight: 600,
      }}
    >
      {label}
    </div>
    <div style={{ marginTop: '6px', fontSize: '22px', fontWeight: 700 }}>
      {value}
    </div>
    {sub && (
      <div style={{ marginTop: '4px', fontSize: '11px', color: '#a1a1aa' }}>
        {sub}
      </div>
    )}
  </div>
);