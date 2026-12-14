import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Copy,
  Download,
  Edit3,
  Map as MapIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";

interface SavedRouteRow {
  id: number;
  user_id: number;
  name: string;
  activity_type: string;
  distance_km: number;
  coordinates: [number, number][]; // stored in DB as [lng, lat]
  created_at?: string;
  times_used?: number;
}

interface UserOption {
  id: number;
  email?: string;
  username?: string;
  full_name?: string;
}

type LatLngTuple = [number, number]; // Leaflet [lat, lng]

const ACTIVITY_COLORS: Record<string, string> = {
  run: "#f97316",
  walk: "#22c55e",
  jog: "#38bdf8",
};

function getRouteColor(activityType: string): string {
  return ACTIVITY_COLORS[activityType?.toLowerCase()] || "#f97316";
}

function haversineKm(a: LatLngTuple, b: LatLngTuple): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function calculateTotalKm(points: LatLngTuple[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1], points[i]);
  }
  return Number(total.toFixed(2));
}

function dbToLeaflet(coords: unknown): LatLngTuple[] {
  if (!Array.isArray(coords)) return [];
  return coords
    .filter(
      (pair): pair is [number, number] =>
        Array.isArray(pair) &&
        pair.length >= 2 &&
        typeof pair[0] === "number" &&
        typeof pair[1] === "number"
    )
    .map(([lng, lat]) => [lat, lng]);
}

function leafletToDb(points: LatLngTuple[]): [number, number][] {
  return points.map(([lat, lng]) => [
    Number(lng.toFixed(6)),
    Number(lat.toFixed(6)),
  ]);
}

export default function RoutesMap() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routesLayerRef = useRef<L.LayerGroup | null>(null);
  const editorLayerRef = useRef<L.LayerGroup | null>(null);

  const [routes, setRoutes] = useState<SavedRouteRow[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activityFilter, setActivityFilter] = useState<string>("All");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Editor state ("view" | "create" | "edit")
  const [mode, setMode] = useState<"view" | "create" | "edit">("view");
  const [formName, setFormName] = useState("");
  const [formActivity, setFormActivity] = useState("Run");
  const [formUserId, setFormUserId] = useState<number>(3);
  const [draftPoints, setDraftPoints] = useState<LatLngTuple[]>([]);

  const selectedRoute = routes.find((r) => r.id === selectedId) || null;

  // Fetch routes and users
  const loadData = async () => {
    if (!supabase) return;
    setLoading(true);
    const [routesRes, usersRes] = await Promise.all([
      supabase
        .from("saved_routes")
        .select("*")
        .order("id", { ascending: true }),
      supabase.from("users").select("*").order("id", { ascending: true }),
    ]);

    if (routesRes.error) {
      setStatusMsg({ type: "err", text: routesRes.error.message });
    } else if (routesRes.data) {
      setRoutes(routesRes.data as SavedRouteRow[]);
    }

    if (!usersRes.error && usersRes.data && usersRes.data.length > 0) {
      setUsers(usersRes.data as UserOption[]);
      setFormUserId((prev) =>
        usersRes.data.some((u) => u.id === prev) ? prev : usersRes.data[0].id
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [14.9025, 121.0401],
      zoom: 15,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    routesLayerRef.current = L.layerGroup().addTo(map);
    editorLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Handle map clicks when drawing/editing
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (mode === "view") return;
      setDraftPoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
    };

    map.on("click", handleMapClick);
    return () => {
      map.off("click", handleMapClick);
    };
  }, [mode]);

  // Render all saved routes on the map
  useEffect(() => {
    const map = mapRef.current;
    const layer = routesLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: LatLngTuple[] = [];

    const visibleRoutes = routes.filter((r) =>
      activityFilter === "All"
        ? true
        : r.activity_type?.toLowerCase() === activityFilter.toLowerCase()
    );

    visibleRoutes.forEach((route) => {
      // Hide the route being actively edited so the interactive editor replaces it
      if (mode === "edit" && route.id === selectedId) return;

      const pts = dbToLeaflet(route.coordinates);
      if (pts.length === 0) return;
      pts.forEach((p) => bounds.push(p));

      const isSelected = route.id === selectedId;
      const color = getRouteColor(route.activity_type);

      const polyline = L.polyline(pts, {
        color,
        weight: isSelected ? 6 : 4,
        opacity: isSelected ? 1 : 0.72,
      }).addTo(layer);

      polyline.bindTooltip(
        `<strong>${route.name}</strong><br/>${route.activity_type} · ${route.distance_km} km`
      );

      polyline.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (mode === "view") {
          setSelectedId(route.id);
          map.fitBounds(polyline.getBounds(), { padding: [50, 50] });
        }
      });

      // Start & End markers for selected route
      if (isSelected && pts.length > 0) {
        L.circleMarker(pts[0], {
          radius: 7,
          color: "#ffffff",
          weight: 2,
          fillColor: "#22c55e",
          fillOpacity: 1,
        })
          .bindTooltip("Start")
          .addTo(layer);

        L.circleMarker(pts[pts.length - 1], {
          radius: 7,
          color: "#ffffff",
          weight: 2,
          fillColor: "#ef4444",
          fillOpacity: 1,
        })
          .bindTooltip("End")
          .addTo(layer);
      }
    });

    if (bounds.length > 0 && selectedId === null && mode === "view") {
      map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40] });
    }
  }, [routes, selectedId, activityFilter, mode]);

  // Render interactive draggable vertices when creating/editing
  useEffect(() => {
    const layer = editorLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (mode === "view" || draftPoints.length === 0) return;

    // Polyline preview
    L.polyline(draftPoints, {
      color: "#fb923c",
      weight: 5,
      dashArray: "8, 6",
    }).addTo(layer);

    // Midpoint '+' handles to insert a bend between vertices
    for (let i = 0; i < draftPoints.length - 1; i++) {
      const a = draftPoints[i];
      const b = draftPoints[i + 1];
      const mid: LatLngTuple = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

      const midMarker = L.circleMarker(mid, {
        radius: 5,
        color: "#fb923c",
        weight: 1.5,
        fillColor: "#14161a",
        fillOpacity: 0.9,
      }).addTo(layer);

      midMarker.bindTooltip("Click to split segment");
      midMarker.on("click", (ev) => {
        L.DomEvent.stopPropagation(ev);
        setDraftPoints((prev) => {
          const copy = [...prev];
          copy.splice(i + 1, 0, mid);
          return copy;
        });
      });
    }

    // Draggable vertex markers
    draftPoints.forEach((pt, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === draftPoints.length - 1;
      const marker = L.marker(pt, {
        draggable: true,
        icon: L.divIcon({
          className: "",
          iconSize: [14, 14],
          iconAnchor: [7, 7],
          html: `<div style="
            width:14px;height:14px;border-radius:50%;
            background:${isStart ? "#22c55e" : isEnd ? "#ef4444" : "#f97316"};
            border:2px solid #fff;box-shadow:0 0 4px rgba(0,0,0,0.8);
          "></div>`,
        }),
      }).addTo(layer);

      marker.bindTooltip(
        `Point #${idx + 1} (Drag to move · Right-click to delete)`
      );

      marker.on("drag", (ev) => {
        const pos = (ev.target as L.Marker).getLatLng();
        setDraftPoints((prev) =>
          prev.map((p, i) => (i === idx ? [pos.lat, pos.lng] : p))
        );
      });

      marker.on("contextmenu", (ev) => {
        L.DomEvent.stopPropagation(ev);
        setDraftPoints((prev) => prev.filter((_, i) => i !== idx));
      });
    });
  }, [mode, draftPoints]);

  const startCreate = () => {
    setStatusMsg(null);
    setSelectedId(null);
    setMode("create");
    setFormName("");
    setFormActivity("Run");
    setDraftPoints([]);
  };

  const startEdit = (route: SavedRouteRow) => {
    setStatusMsg(null);
    setSelectedId(route.id);
    setMode("edit");
    setFormName(route.name);
    setFormActivity(route.activity_type || "Run");
    setFormUserId(route.user_id);
    const pts = dbToLeaflet(route.coordinates);
    setDraftPoints(pts);
    if (pts.length > 0 && mapRef.current) {
      mapRef.current.fitBounds(L.latLngBounds(pts), { padding: [60, 60] });
    }
  };

  const cancelEditor = () => {
    setMode("view");
    setDraftPoints([]);
  };

  const closeLoop = () => {
    if (draftPoints.length < 3) return;
    setDraftPoints((prev) => [...prev, prev[0]]);
  };

  const reverseRoute = () => {
    setDraftPoints((prev) => [...prev].reverse());
  };

  const handleSave = async () => {
    if (!supabase) return;
    if (!formName.trim()) {
      setStatusMsg({ type: "err", text: "Please enter a route name." });
      return;
    }
    if (draftPoints.length < 2) {
      setStatusMsg({
        type: "err",
        text: "Click at least 2 points on the map to form a route.",
      });
      return;
    }

    setSaving(true);
    setStatusMsg(null);

    const payload = {
      name: formName.trim(),
      activity_type: formActivity,
      user_id: Number(formUserId),
      distance_km: calculateTotalKm(draftPoints),
      coordinates: leafletToDb(draftPoints),
    };

    if (mode === "create") {
      const { data, error } = await supabase
        .from("saved_routes")
        .insert([{ ...payload, times_used: 0 }])
        .select()
        .single();

      setSaving(false);
      if (error) {
        setStatusMsg({ type: "err", text: error.message });
        return;
      }
      setStatusMsg({ type: "ok", text: `Created "${payload.name}".` });
      setMode("view");
      setDraftPoints([]);
      await loadData();
      if (data) setSelectedId((data as SavedRouteRow).id);
    } else if (mode === "edit" && selectedId !== null) {
      const { error } = await supabase
        .from("saved_routes")
        .update(payload)
        .eq("id", selectedId);

      setSaving(false);
      if (error) {
        setStatusMsg({ type: "err", text: error.message });
        return;
      }
      setStatusMsg({ type: "ok", text: `Updated "${payload.name}".` });
      setMode("view");
      setDraftPoints([]);
      await loadData();
    }
  };

  const handleDelete = async (route: SavedRouteRow) => {
    if (!supabase) return;
    const confirmed = window.confirm(
      `Delete route "${route.name}" (#${route.id})? This cannot be undone.`
    );
    if (!confirmed) return;

    const { error } = await supabase
      .from("saved_routes")
      .delete()
      .eq("id", route.id);

    if (error) {
      setStatusMsg({ type: "err", text: error.message });
      return;
    }

    if (selectedId === route.id) setSelectedId(null);
    setMode("view");
    setStatusMsg({ type: "ok", text: `Deleted "${route.name}".` });
    await loadData();
  };

  const handleDuplicate = async (route: SavedRouteRow) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("saved_routes")
      .insert([
        {
          user_id: route.user_id,
          name: `${route.name} (Copy)`,
          activity_type: route.activity_type,
          distance_km: route.distance_km,
          coordinates: route.coordinates,
          times_used: 0,
        },
      ])
      .select()
      .single();

    if (error) {
      setStatusMsg({ type: "err", text: error.message });
      return;
    }
    setStatusMsg({ type: "ok", text: `Duplicated "${route.name}".` });
    await loadData();
    if (data) setSelectedId((data as SavedRouteRow).id);
  };

  const handleExportGeoJson = (route: SavedRouteRow) => {
    const geojson = {
      type: "Feature",
      properties: {
        id: route.id,
        name: route.name,
        activity_type: route.activity_type,
        distance_km: route.distance_km,
      },
      geometry: {
        type: "LineString",
        coordinates: route.coordinates,
      },
    };
    const blob = new Blob([JSON.stringify(geojson, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${route.name.toLowerCase().replace(/\s+/g, "-")}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const draftDistance = calculateTotalKm(draftPoints);
  const loopGapMeters =
    draftPoints.length >= 2
      ? Math.round(
          haversineKm(draftPoints[0], draftPoints[draftPoints.length - 1]) * 1000
        )
      : 0;

  return (
    <div className="content">
      {/* PAGE HEADER */}
      <section className="page-heading">
        <div className="home-icon">
          <MapIcon size={20} />
        </div>
        <div>
          <h1>Routes Map Manager</h1>
          <div className="breadcrumb">
            <span>SafeStride</span>
            <b>/</b>
            <span>Admin Dashboard</span>
            <b>/</b>
            <strong>routes-map</strong>
          </div>
        </div>
      </section>

      {statusMsg && (
        <div
          style={{
            marginTop: "14px",
            padding: "10px 14px",
            borderRadius: "8px",
            fontSize: "13px",
            background:
              statusMsg.type === "ok"
                ? "rgba(34, 197, 94, 0.15)"
                : "rgba(239, 68, 68, 0.18)",
            border: `1px solid ${
              statusMsg.type === "ok"
                ? "rgba(34, 197, 94, 0.4)"
                : "rgba(239, 68, 68, 0.4)"
            }`,
            color: statusMsg.type === "ok" ? "#86efac" : "#fca5a5",
          }}
        >
          {statusMsg.text}
        </div>
      )}

      {/* MAIN SPLIT LAYOUT */}
      <div
        style={{
          marginTop: "18px",
          display: "grid",
          gridTemplateColumns: "340px 1fr",
          gap: "16px",
          alignItems: "start",
        }}
      >
        {/* LEFT PANEL: ROUTE LIST OR EDITOR */}
        <div
          style={{
            background: "#14161a",
            border: "1px solid #272a30",
            borderRadius: "12px",
            padding: "16px",
            color: "#f4f4f5",
          }}
        >
          {mode === "view" ? (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "12px",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "16px" }}>
                  Saved Routes ({routes.length})
                </h2>
                <button
                  onClick={startCreate}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "#f97316",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    padding: "7px 12px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <Plus size={14} /> New Route
                </button>
              </div>

              {/* ACTIVITY FILTER */}
              <div
                style={{
                  display: "flex",
                  gap: "6px",
                  flexWrap: "wrap",
                  marginBottom: "12px",
                }}
              >
                {["All", "Run", "Walk", "Jog"].map((type) => (
                  <button
                    key={type}
                    onClick={() => setActivityFilter(type)}
                    style={{
                      background:
                        activityFilter === type ? "#f97316" : "#1f232b",
                      color: activityFilter === type ? "#fff" : "#a1a1aa",
                      border: "1px solid #2e333d",
                      borderRadius: "6px",
                      padding: "4px 9px",
                      fontSize: "11px",
                      cursor: "pointer",
                    }}
                  >
                    {type}
                  </button>
                ))}
              </div>

              {loading ? (
                <p style={{ fontSize: "13px", color: "#9ca3af" }}>
                  Loading routes...
                </p>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    maxHeight: "480px",
                    overflowY: "auto",
                  }}
                >
                  {routes
                    .filter((r) =>
                      activityFilter === "All"
                        ? true
                        : r.activity_type?.toLowerCase() ===
                          activityFilter.toLowerCase()
                    )
                    .map((route) => {
                      const active = route.id === selectedId;
                      return (
                        <div
                          key={route.id}
                          onClick={() => {
                            setSelectedId(route.id);
                            const pts = dbToLeaflet(route.coordinates);
                            if (pts.length > 0 && mapRef.current) {
                              mapRef.current.fitBounds(L.latLngBounds(pts), {
                                padding: [60, 60],
                              });
                            }
                          }}
                          style={{
                            background: active ? "#222630" : "#1a1d24",
                            border: `1px solid ${
                              active ? "#f97316" : "#2b2f38"
                            }`,
                            borderRadius: "9px",
                            padding: "10px 12px",
                            cursor: "pointer",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <strong style={{ fontSize: "13px" }}>
                              {route.name}
                            </strong>
                            <span
                              style={{
                                fontSize: "11px",
                                color: getRouteColor(route.activity_type),
                                fontWeight: 600,
                              }}
                            >
                              {route.activity_type}
                            </span>
                          </div>

                          <div
                            style={{
                              fontSize: "11px",
                              color: "#9ca3af",
                              marginTop: "4px",
                            }}
                          >
                            {route.distance_km} km · {route.times_used ?? 0}{" "}
                            uses · {route.coordinates?.length ?? 0} pts
                          </div>

                          <div
                            style={{
                              display: "flex",
                              gap: "6px",
                              marginTop: "8px",
                              flexWrap: "wrap",
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => startEdit(route)}
                              style={miniBtnStyle}
                              title="Edit geometry & details"
                            >
                              <Edit3 size={12} /> Edit
                            </button>
                            <button
                              onClick={() => handleDuplicate(route)}
                              style={miniBtnStyle}
                              title="Duplicate route"
                            >
                              <Copy size={12} /> Clone
                            </button>
                            <button
                              onClick={() => handleExportGeoJson(route)}
                              style={miniBtnStyle}
                              title="Download GeoJSON"
                            >
                              <Download size={12} /> GeoJSON
                            </button>
                            <button
                              onClick={() => handleDelete(route)}
                              style={{
                                ...miniBtnStyle,
                                color: "#f87171",
                                borderColor: "rgba(248,113,113,0.35)",
                              }}
                              title="Delete route"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </>
          ) : (
            /* CREATE / EDIT FORM */
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "16px" }}>
                  {mode === "create"
                    ? "Create New Route"
                    : `Edit: ${selectedRoute?.name}`}
                </h2>
                <button onClick={cancelEditor} style={miniBtnStyle}>
                  <X size={14} /> Cancel
                </button>
              </div>

              <p style={{ margin: 0, fontSize: "12px", color: "#9ca3af" }}>
                Click on the map to add points, drag vertices to adjust, click
                midpoints to insert bends, or right-click a point to delete it.
              </p>

              <div>
                <label style={labelStyle}>Route Name</label>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Poblacion Morning Loop"
                  style={inputStyle}
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "8px",
                }}
              >
                <div>
                  <label style={labelStyle}>Activity Type</label>
                  <select
                    value={formActivity}
                    onChange={(e) => setFormActivity(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="Run">Run</option>
                    <option value="Walk">Walk</option>
                    <option value="Jog">Jog</option>
                    
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Owner User ID</label>
                  <select
                    value={formUserId}
                    onChange={(e) => setFormUserId(Number(e.target.value))}
                    style={inputStyle}
                  >
                    {users.length > 0 ? (
                      users.map((u) => (
                        <option key={u.id} value={u.id}>
                          #{u.id}{" "}
                          {u.full_name || u.username || u.email || ""}
                        </option>
                      ))
                    ) : (
                      <option value={3}>User #3</option>
                    )}
                  </select>
                </div>
              </div>

              {/* LIVE METRICS */}
              <div
                style={{
                  background: "#1a1d24",
                  border: "1px solid #2b2f38",
                  borderRadius: "8px",
                  padding: "10px",
                  fontSize: "12px",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>
                  Distance: <strong>{draftDistance} km</strong>
                </span>
                <span>
                  Vertices: <strong>{draftPoints.length}</strong>
                </span>
                <span>
                  Loop Gap: <strong>{loopGapMeters} m</strong>
                </span>
              </div>

              {/* GEOMETRY HELPERS */}
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={closeLoop}
                  disabled={draftPoints.length < 3}
                  style={miniBtnStyle}
                >
                  Close Loop
                </button>
                <button
                  type="button"
                  onClick={reverseRoute}
                  disabled={draftPoints.length < 2}
                  style={miniBtnStyle}
                >
                  <RefreshCw size={12} /> Reverse
                </button>
                <button
                  type="button"
                  onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                  disabled={draftPoints.length === 0}
                  style={miniBtnStyle}
                >
                  <RotateCcw size={12} /> Undo Point
                </button>
              </div>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  background: "#f97316",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  padding: "10px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <Save size={15} />
                {saving ? "Saving..." : "Save Route to Database"}
              </button>
            </div>
          )}
        </div>

        {/* RIGHT PANEL: INTERACTIVE LEAFLET MAP */}
        <div
          style={{
            background: "#14161a",
            border: "1px solid #272a30",
            borderRadius: "12px",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            ref={mapContainerRef}
            style={{ width: "100%", height: "600px", zIndex: 1 }}
          />
        </div>
      </div>
    </div>
  );
}

const miniBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
  background: "#1f232b",
  color: "#e4e4e7",
  border: "1px solid #2f3540",
  borderRadius: "6px",
  padding: "4px 8px",
  fontSize: "11px",
  cursor: "pointer",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "11px",
  color: "#9ca3af",
  marginBottom: "4px",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "#1a1d24",
  color: "#f4f4f5",
  border: "1px solid #2f3540",
  borderRadius: "7px",
  padding: "8px 10px",
  fontSize: "13px",
  boxSizing: "border-box",
};