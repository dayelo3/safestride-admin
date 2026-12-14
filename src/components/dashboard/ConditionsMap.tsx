import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { supabase } from "../../lib/supabaseClient";

type PieceRow = {
  piece_key: string;
  tag_key: string;
  reviewers: number;
};

const CELL_SIZE_DEG = 0.0005; // same grid as backend/pieces.js
const MIN_REVIEWERS = 1; // keep in sync with the backend setting

// Tags drawn green. Everything else is drawn red. Edit this list to match your tags.
const GOOD_TAGS = ["clean", "low_traffic", "well_lit"];

const labelOf = (tag: string) => tag.replace(/_/g, " ");

function ConditionsMap() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [rows, setRows] = useState<PieceRow[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load the anonymous summary (admins only, enforced in the database)
  useEffect(() => {
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }

    supabase.rpc("get_condition_summary").then(({ data, error }) => {
      if (error) {
        setError(error.message);
        return;
      }

      const usable = ((data ?? []) as PieceRow[])
        .map((r) => ({ ...r, reviewers: Number(r.reviewers) }))
        .filter((r) => r.reviewers >= MIN_REVIEWERS);

      setRows(usable);
      if (usable.length > 0) setSelectedTag(usable[0].tag_key);
    });
  }, []);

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

  // Draw one square per road piece for the selected condition
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer || !selectedTag) return;

    layer.clearLayers();

    const color = GOOD_TAGS.includes(selectedTag) ? "#22c55e" : "#ef4444";

    rows
      .filter((r) => r.tag_key === selectedTag)
      .forEach((r) => {
        const [latIdx, lngIdx] = r.piece_key.split(":").map(Number);
        if (Number.isNaN(latIdx) || Number.isNaN(lngIdx)) return;

        const south = latIdx * CELL_SIZE_DEG;
        const west = lngIdx * CELL_SIZE_DEG;

        L.rectangle(
          [
            [south, west],
            [south + CELL_SIZE_DEG, west + CELL_SIZE_DEG],
          ],
          { color, weight: 1, fillColor: color, fillOpacity: 0.5 }
        )
          .bindTooltip(
            `${labelOf(r.tag_key)} · ${r.reviewers} reviewer${
              r.reviewers === 1 ? "" : "s"
            }`
          )
          .addTo(layer);
      });

    const bounds = L.featureGroup(layer.getLayers()).getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 17 });
    }
  }, [rows, selectedTag]);

  const tags = Array.from(new Set(rows.map((r) => r.tag_key)));

  return (
    <div
      style={{
        background: "#14161a",
        border: "1px solid #272a30",
        borderRadius: "12px",
        padding: "20px",
        color: "#f4f4f5",
      }}
    >
      <h2 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 600 }}>
        Route Conditions
      </h2>
      <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#9ca3af" }}>
        Where runners reported each condition. Only anonymous road pieces are
        shown, never individual routes.
      </p>

      {error && (
        <p style={{ margin: "0 0 10px", fontSize: "12px", color: "#fca5a5" }}>
          {error}
        </p>
      )}

      <div
        style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "12px" }}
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

      <div
        ref={mapContainerRef}
        style={{ width: "100%", height: "320px", borderRadius: "8px", zIndex: 1 }}
      />
    </div>
  );
}

export default ConditionsMap;