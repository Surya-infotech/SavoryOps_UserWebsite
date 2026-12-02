import { useMemo, useState } from "react";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import LockIcon from "@mui/icons-material/Lock";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CircularProgress from "@mui/material/CircularProgress";

const getDefaultTableLayout = (tbl, idx) => {
  const raw = tbl?.layout || {};
  const hasCoords =
    raw.x !== null &&
    raw.x !== undefined &&
    !isNaN(Number(raw.x)) &&
    raw.y !== null &&
    raw.y !== undefined &&
    !isNaN(Number(raw.y));
  if (hasCoords) {
    return {
      x: Number(raw.x),
      y: Number(raw.y),
      width: Math.min(40, Math.max(8, Number(raw.width) || 15)),
      height: Math.min(40, Math.max(8, Number(raw.height) || 15)),
      shape: raw.shape || "rect",
      rotation: Number(raw.rotation) || 0,
    };
  }
  const cols = 4;
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  return {
    x: 5 + col * 23,
    y: 8 + row * 24,
    width: 17,
    height: 17,
    shape: raw.shape || "rect",
    rotation: Number(raw.rotation) || 0,
  };
};

const FloorPlanPicker = ({
  areas = [],
  tables = [],
  selectedTable = null,
  onSelectTable,
  onSelectSuggestedTime = null,
  loading = false,
  slotErrorMessage = "",
  translations = {},
}) => {
  const resolvedAreas = useMemo(() => {
    if (Array.isArray(areas) && areas.length > 0) {
      return areas.map((a) => ({
        areaid: Number(a.areaid),
        areaname: a.areaname || `Area ${a.areaid}`,
        tables: Array.isArray(a.tables)
          ? a.tables
          : tables.filter((t) => Number(t.areaid) === Number(a.areaid)),
      }));
    }
    const map = new Map();
    tables.forEach((t) => {
      const aId = Number(t.areaid);
      if (!map.has(aId)) {
        map.set(aId, {
          areaid: aId,
          areaname: t.areaname || "Main Area",
          tables: [],
        });
      }
      map.get(aId).tables.push(t);
    });
    return Array.from(map.values());
  }, [areas, tables]);

  const [manualAreaId, setManualAreaId] = useState(null);
  const [inspectedTableId, setInspectedTableId] = useState(null);

  const activeAreaId = useMemo(() => {
    if (manualAreaId !== null && resolvedAreas.some((a) => a.areaid === manualAreaId)) {
      return manualAreaId;
    }
    if (
      selectedTable?.areaid &&
      resolvedAreas.some((a) => a.areaid === Number(selectedTable.areaid))
    ) {
      return Number(selectedTable.areaid);
    }
    return resolvedAreas[0]?.areaid ?? null;
  }, [manualAreaId, selectedTable, resolvedAreas]);

  const currentArea = useMemo(
    () =>
      resolvedAreas.find((a) => a.areaid === activeAreaId) ||
      resolvedAreas[0] ||
      null,
    [resolvedAreas, activeAreaId]
  );

  const visibleTables = useMemo(() => {
    if (!currentArea) return [];
    return Array.isArray(currentArea.tables) ? currentArea.tables : [];
  }, [currentArea]);

  const inspectedTable = useMemo(() => {
    if (!inspectedTableId) return null;
    const found = visibleTables.find(
      (t) => Number(t.tableid) === Number(inspectedTableId)
    );
    return found && found.slotState !== "available" ? found : null;
  }, [visibleTables, inspectedTableId]);

  if (loading) {
    return (
      <div className="field-loading-placeholder">
        <CircularProgress size={18} />
        <span>{translations.loadingtables || "Loading floor plan..."}</span>
      </div>
    );
  }

  if (slotErrorMessage) {
    return (
      <div className="floor-slot-alert error">
        <InfoOutlinedIcon fontSize="small" />
        <span>{slotErrorMessage}</span>
      </div>
    );
  }

  if (!resolvedAreas.length) {
    return (
      <div className="notice-chip">
        {translations.notablefound || "No tables available for this branch"}
      </div>
    );
  }

  const handleNodeTap = (tbl) => {
    const state = tbl.slotState || "available";
    if (state === "available") {
      setInspectedTableId(null);
      onSelectTable?.(tbl);
    } else {
      setInspectedTableId(Number(tbl.tableid));
    }
  };

  return (
    <div className="website-floorplan-picker">
      {/* Area Pills */}
      <div className="floor-area-tabs">
        {resolvedAreas.map((area) => {
          const areaTbls = Array.isArray(area.tables) ? area.tables : [];
          const freeCount = areaTbls.filter(
            (t) => (t.slotState || "available") === "available"
          ).length;
          return (
            <button
              key={area.areaid}
              type="button"
              className={`floor-area-tab ${
                area.areaid === currentArea?.areaid ? "active" : ""
              }`}
              onClick={() => {
                setManualAreaId(area.areaid);
                setInspectedTableId(null);
              }}
            >
              <span>{area.areaname}</span>
              <span className="area-pill-badge">
                {freeCount}/{areaTbls.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive 16:9 Stage */}
      <div className="floor-canvas-shell">
        <div className="floor-canvas-stage">
          {visibleTables.map((tbl, idx) => {
            const layout = getDefaultTableLayout(tbl, idx);
            const state = tbl.slotState || (tbl.status === false ? "inactive" : "available");
            const isSelected =
              selectedTable &&
              Number(selectedTable.tableid) === Number(tbl.tableid);
            const isSelectable = state === "available";

            const titleText =
              state === "reserved" && tbl.conflictingReservation?.slotLabel
                ? `${tbl.tableno}: Reserved (${tbl.conflictingReservation.slotLabel})`
                : `${tbl.tableno} (${tbl.capacity} ${translations.seats || "seats"})${
                    tbl.slotReason ? ` — ${tbl.slotReason}` : ""
                  }`;

            return (
              <button
                key={tbl.tableid || tbl._id}
                type="button"
                title={titleText}
                onClick={() => handleNodeTap(tbl)}
                className={[
                  "floor-node",
                  `shape-${layout.shape || "rect"}`,
                  `state-${state}`,
                  isSelected ? "is-selected" : "",
                  !isSelectable ? "is-locked" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  left: `${layout.x}%`,
                  top: `${layout.y}%`,
                  width: `${layout.width}%`,
                  height: `${layout.height}%`,
                  transform: layout.rotation
                    ? `rotate(${layout.rotation}deg)`
                    : undefined,
                }}
              >
                <div
                  className="floor-node-content"
                  style={
                    layout.rotation
                      ? { transform: `rotate(${-layout.rotation}deg)` }
                      : undefined
                  }
                >
                  <span className="node-name">
                    {isSelected && <CheckCircleIcon style={{ fontSize: 13 }} />}
                    {state === "reserved" && <LockIcon style={{ fontSize: 12 }} />}
                    <span>{tbl.tableno}</span>
                  </span>
                  <span className="node-cap">{tbl.capacity}p</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Table Summary */}
      {selectedTable && (
        <div className="floor-selected-banner">
          <CheckCircleIcon fontSize="small" />
          <span>
            {translations.selected || "Selected"}:{" "}
            <strong>{selectedTable.tableno}</strong> ({selectedTable.areaname} ·{" "}
            {selectedTable.capacity} {translations.seats || "seats"})
          </span>
        </div>
      )}

      {/* Locked / Undersized Explanation + Nearby Free Times */}
      {inspectedTable && (
        <div className="floor-slot-alert info">
          <div className="slot-alert-top">
            <InfoOutlinedIcon fontSize="small" />
            <span>
              <strong>{inspectedTable.tableno}:</strong>{" "}
              {inspectedTable.conflictingReservation?.slotLabel
                ? `${translations.reservedinwindow || "Reserved"} (${inspectedTable.conflictingReservation.slotLabel})`
                : inspectedTable.slotReason ||
                  translations.unavailable ||
                  "Unavailable for this slot"}
            </span>
          </div>
          {Array.isArray(inspectedTable.nearbyFreeSlots) &&
            inspectedTable.nearbyFreeSlots.length > 0 &&
            onSelectSuggestedTime && (
              <div className="nearby-slots-row">
                <span className="nearby-label">
                  <AccessTimeIcon style={{ fontSize: 14 }} />
                  {translations.nearbyfreetimes || "Free times for this table:"}
                </span>
                <div className="nearby-chips">
                  {inspectedTable.nearbyFreeSlots.map((slot) => (
                    <button
                      key={slot.time24h}
                      type="button"
                      className="nearby-slot-chip"
                      onClick={() => onSelectSuggestedTime(slot.time24h, inspectedTable)}
                    >
                      {slot.time12h}
                    </button>
                  ))}
                </div>
              </div>
            )}
        </div>
      )}

      {/* Color Legend */}
      <div className="floor-legend">
        <span className="legend-item">
          <span className="dot available" />
          {translations.available || "Available"}
        </span>
        <span className="legend-item">
          <span className="dot selected" />
          {translations.selected || "Selected"}
        </span>
        <span className="legend-item">
          <span className="dot reserved" />
          {translations.reserved || "Reserved"}
        </span>
        <span className="legend-item">
          <span className="dot occupied" />
          {translations.occupied || "Occupied"}
        </span>
        <span className="legend-item">
          <span className="dot undersized" />
          {translations.smallcapacity || "Too Small"}
        </span>
      </div>
    </div>
  );
};

export default FloorPlanPicker;
