import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { supabase } from "../../lib/supabaseClient";

type MarkRow = {
  piece_key: string;
  tag_key: string;
};

const CELL_SIZE_DEG = 0.0005; // same grid as backend/pieces.js

// Tags drawn green. Everything else is drawn red. Keep in sync with ConditionsMap.
// Tags drawn red. Everything else is drawn green. Keep in sync with backend/helpers/summary.js.
const WARNING_TAGS = [
  "heavy_traffic", "many_intersections", "dusty_dirty", "stray_dogs",
  "no_sidewalk", "uneven_road", "partially_lit", "poorly_lit", "no_lights",
];

const labelOf = (tag: string) => tag.replace(/_/g, " ");

type ReviewMarksMapProps = {
  reviewId: string;
};

function ReviewMarksMap({ reviewId }: ReviewMarksMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [marks, setMarks] = useState<MarkRow[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load this review's marks (admins only, enforced in the database)
  useEffect(() => {
    if (!supabase) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }

    supabase
      .rpc("get_review_marks", { p_review_id: reviewId })
      .then(({ data, error }) => {
        if (error) {
          setError(error.message);
        } else {
          const rows = (data ?? []) as MarkRow[];
          setMarks(rows);
          if (rows.length > 0) setSelectedTag(rows[0].tag_key);
        }
        setLoading(false);
      });
  }, [reviewId]);

  // Create the map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [14.9025, 121.0401],
      zoom: 15,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Draw one square per marked road piece for the selected condition
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer || !selectedTag) return;

    layer.clearLayers();

        const color = WARNING_TAGS.includes(selectedTag) ? "#ef4444" : "#22c55e";   // CHANGED

    marks
      .filter((m) => m.tag_key === selectedTag)
      .forEach((m) => {
        const [latIdx, lngIdx] = m.piece_key.split(":").map(Number);
        if (Number.isNaN(latIdx) || Number.isNaN(lngIdx)) return;

        const south = latIdx * CELL_SIZE_DEG;
        const west = lngIdx * CELL_SIZE_DEG;

        L.rectangle(
          [
            [south, west],
            [south + CELL_SIZE_DEG, west + CELL_SIZE_DEG],
          ],
          { color, weight: 1, fillColor: color, fillOpacity: 0.6 }
        ).addTo(layer);
      });

    // The map was created while its box was still 0px tall, so tell it the real size
    map.invalidateSize();

    const bounds = L.featureGroup(layer.getLayers()).getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
    }
  }, [marks, selectedTag]);

  const tags = Array.from(new Set(marks.map((m) => m.tag_key)));

  return (
    <div style={{ marginTop: "10px" }}>
      {loading && (
        <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#9ca3af" }}>
          Loading marks...
        </p>
      )}

      {error && (
        <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#fca5a5" }}>
          {error}
        </p>
      )}

      {!loading && !error && marks.length === 0 && (
        <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#71717a" }}>
          This review has no marked stretches.
        </p>
      )}

      {tags.length > 0 && (
        <div
          style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}
        >
          {tags.map((tag) => (
            <button
              key={tag}
              onClick={() => setSelectedTag(tag)}
              style={{
                background: selectedTag === tag ? "#f97316" : "#1f232b",
                color: selectedTag === tag ? "#fff" : "#a1a1aa",
                border: "1px solid #2e333d",
                borderRadius: "6px",
                padding: "4px 9px",
                fontSize: "11px",
                cursor: "pointer",
                textTransform: "capitalize",
              }}
            >
              {labelOf(tag)}
            </button>
          ))}
        </div>
      )}

      <div
        ref={mapContainerRef}
        style={{
          width: "100%",
          height: marks.length > 0 ? "260px" : "0px",
          borderRadius: "8px",
          zIndex: 1,
        }}
      />
    </div>
  );
}

export default ReviewMarksMap;