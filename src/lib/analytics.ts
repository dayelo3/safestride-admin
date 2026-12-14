import { supabase } from './supabaseClient';


export interface AnalyticsSummary {
  totalUsers: number;
  totalSavedRoutes: number;
  totalRouteUses: number;
  totalSessions: number;
  totalDistanceKm: number;
  totalCalories: number;
  avgSafetyRating: number;
  avgCleanlinessRating: number;
  avgTerrainRating: number;
  pendingReviews: number;
  topRoutes: {
    id: number;
    name: string | null;
    activity_type: string | null;
    distance_km: number | null;
    times_used: number | null;
  }[];
  activityBreakdown: {
    activity_type: string;
    count: number;
    distance_km: number;
  }[];
}

export async function fetchSafeStrideAnalytics(
  excludeSamples = true
): Promise<AnalyticsSummary> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env and restart npm run dev.'
    );
  }

  const client = supabase;

  const [usersRes, routesRes, sessionsRes, reviewsRes, statsRes] =
    await Promise.all([
      client.from('users').select('id', { count: 'exact', head: true }),
      client
        .from('saved_routes')
        .select('id, name, activity_type, distance_km, times_used')
        .order('times_used', { ascending: false }),
      excludeSamples
        ? client
            .from('activity_sessions')
            .select('id, activity_type, distance_km, calories, is_sample')
            .or('is_sample.is.null,is_sample.eq.0')
        : client
            .from('activity_sessions')
            .select('id, activity_type, distance_km, calories, is_sample'),
      excludeSamples
        ? client
            .from('reviews')
            .select(
              'safety_rating, cleanliness_rating, terrain_rating, status, is_sample'
            )
            .or('is_sample.is.null,is_sample.eq.0')
        : client
            .from('reviews')
            .select(
              'safety_rating, cleanliness_rating, terrain_rating, status, is_sample'
            ),
      client.from('user_stats').select('total_distance, total_calories'),
    ]);

  if (usersRes.error) throw usersRes.error;
  if (routesRes.error) throw routesRes.error;
  if (sessionsRes.error) throw sessionsRes.error;
  if (reviewsRes.error) throw reviewsRes.error;
  if (statsRes.error) throw statsRes.error;

  const routes = routesRes.data ?? [];
  const sessions = sessionsRes.data ?? [];
  const reviews = reviewsRes.data ?? [];
  const stats = statsRes.data ?? [];

  const totalRouteUses = routes.reduce(
    (sum, r) => sum + (Number(r.times_used) || 0),
    0
  );

  const sessionDistance = sessions.reduce(
    (sum, s) => sum + (Number(s.distance_km) || 0),
    0
  );
  const statsDistance = stats.reduce(
    (sum, st) => sum + (Number(st.total_distance) || 0),
    0
  );
  const totalDistanceKm = sessionDistance > 0 ? sessionDistance : statsDistance;

  const sessionCalories = sessions.reduce(
    (sum, s) => sum + (Number(s.calories) || 0),
    0
  );
  const statsCalories = stats.reduce(
    (sum, st) => sum + (Number(st.total_calories) || 0),
    0
  );
  const totalCalories = sessionCalories > 0 ? sessionCalories : statsCalories;

  const avg = (values: number[]) =>
    values.length
      ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2))
      : 0;

  const avgSafetyRating = avg(
    reviews
      .map((r) => Number(r.safety_rating))
      .filter((n) => !Number.isNaN(n) && n > 0)
  );
  const avgCleanlinessRating = avg(
    reviews
      .map((r) => Number(r.cleanliness_rating))
      .filter((n) => !Number.isNaN(n) && n > 0)
  );
  const avgTerrainRating = avg(
    reviews
      .map((r) => Number(r.terrain_rating))
      .filter((n) => !Number.isNaN(n) && n > 0)
  );

  const pendingReviews = reviews.filter(
    (r) => (r.status ?? '').toLowerCase() === 'pending'
  ).length;

  const activityMap = new Map<
    string,
    { activity_type: string; count: number; distance_km: number }
  >();

  for (const session of sessions) {
    const type = (session.activity_type || 'unspecified').toLowerCase();
    const existing = activityMap.get(type) ?? {
      activity_type: type,
      count: 0,
      distance_km: 0,
    };
    existing.count += 1;
    existing.distance_km += Number(session.distance_km) || 0;
    activityMap.set(type, existing);
  }

  return {
    totalUsers: usersRes.count ?? 0,
    totalSavedRoutes: routes.length,
    totalRouteUses,
    totalSessions: sessions.length,
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    totalCalories: Math.round(totalCalories),
    avgSafetyRating,
    avgCleanlinessRating,
    avgTerrainRating,
    pendingReviews,
    topRoutes: routes.slice(0, 5),
    activityBreakdown: Array.from(activityMap.values()).map((item) => ({
      ...item,
      distance_km: Number(item.distance_km.toFixed(2)),
    })),
  };
}