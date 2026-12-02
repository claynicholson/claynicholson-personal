"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MIT = { base: "/isometricmit/tiles", focus: { x: 0.47, y: 0.56, zoom: 0.75 }, label: "Isometric pixel-art map of MIT and Kendall Square. Drag to pan, scroll or pinch to zoom." };
const MAX_SCALE = 4; // screen px per map px; above 1 the art is enlarged with hard edges

// Pan-and-zoom viewer for a pyramid of image tiles. No map library: the map is
// a flat picture, so a transform plus "which tiles are on screen" is all it needs.
// base: where the tile pyramid lives. focus: the first view (map fractions, and zoom relative to "fill the box").
// geo: how latitude/longitude land on the map ({ lat0, lon0, x0, y0, kx, ky }: map px per degree around a known
// point). When given, the viewer shows a place search.
export default function MapViewer({ base = MIT.base, focus = MIT.focus, label = MIT.label, geo = null }) {
  const boxRef = useRef(null);
  const [manifest, setManifest] = useState(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // scale: screen px per map px. x, y: map point at the top-left of the box.
  const [view, setView] = useState(null);
  const viewRef = useRef(null);
  viewRef.current = view;
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | loading | empty | error
  const [pin, setPin] = useState(null);

  useEffect(() => {
    fetch(`${base}/manifest.json`)
      .then((r) => r.json())
      .then((m) => setManifest({ ...m, sets: Object.fromEntries(Object.entries(m.tiles).map(([z, list]) => [z, new Set(list)])) }));
  }, [base]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clamp = useCallback(
    (v) => {
      if (!manifest || !size.w) return v;
      const min = Math.min(size.w / manifest.width, size.h / manifest.height) * 0.9;
      const scale = Math.min(MAX_SCALE, Math.max(min, v.scale));
      const vw = size.w / scale;
      const vh = size.h / scale;
      // The view stays inside the map. Where the whole map fits along an axis it is centred there, so
      // zooming out always ends with the map in the middle of the window, not pushed into a corner.
      const x = vw >= manifest.width ? (manifest.width - vw) / 2 : Math.min(manifest.width - vw, Math.max(0, v.x));
      const y = vh >= manifest.height ? (manifest.height - vh) / 2 : Math.min(manifest.height - vh, Math.max(0, v.y));
      return { scale, x, y };
    },
    [manifest, size]
  );

  // First view: the focus point, filling the box.
  useEffect(() => {
    if (!manifest || !size.w || viewRef.current) return;
    const scale = Math.max(size.w / manifest.width, size.h / manifest.height) * focus.zoom;
    const cx = manifest.width * focus.x;
    const cy = manifest.height * focus.y;
    setView(clamp({ scale, x: cx - size.w / scale / 2, y: cy - size.h / scale / 2 }));
  }, [manifest, size, clamp, focus]);

  const zoomAt = useCallback(
    (factor, sx, sy) => {
      setView((v) => {
        if (!v) return v;
        const scale = Math.min(MAX_SCALE, v.scale * factor);
        const mx = v.x + sx / v.scale;
        const my = v.y + sy / v.scale;
        return clamp({ scale, x: mx - sx / scale, y: my - sy / scale });
      });
    },
    [clamp]
  );

  // Wheel needs a non-passive listener so the page does not scroll.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (e.target.closest?.(".isomit-search")) return; // let the result list scroll
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const local = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const startGesture = () => {
    const pts = [...pointers.current.values()];
    const v = viewRef.current;
    if (!v || !pts.length) return (gesture.current = null);
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    gesture.current = { cx, cy, dist, view: v };
  };

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    startGesture();
  };

  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    if (!g) return;
    const pts = [...pointers.current.values()];
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    let scale = g.view.scale;
    if (pts.length > 1 && g.dist > 0) scale = Math.min(MAX_SCALE, scale * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / g.dist));
    // The map point under the gesture's starting centre stays under its current centre.
    const mx = g.view.x + g.cx / g.view.scale;
    const my = g.view.y + g.cy / g.view.scale;
    setView(clamp({ scale, x: mx - cx / scale, y: my - cy / scale }));
  };

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    startGesture();
  };

  const tiles = [];
  if (manifest && view && size.w) {
    const { maxZoom, tile: T, levels, sets } = manifest;
    // Sharpest level needed for this scale, drawn over the coarsest level as a backdrop.
    let z = maxZoom;
    while (z > 0 && 1 / 2 ** (maxZoom - (z - 1)) >= view.scale) z--;
    for (const level of z === 0 ? [0] : [0, z]) {
      const ls = 1 / 2 ** (maxZoom - level); // level px per map px
      const span = T / ls; // map px covered by one tile
      const { cols, rows, w, h } = levels[level];
      const x0 = Math.max(0, Math.floor(view.x / span));
      const y0 = Math.max(0, Math.floor(view.y / span));
      const x1 = Math.min(cols - 1, Math.floor((view.x + size.w / view.scale) / span));
      const y1 = Math.min(rows - 1, Math.floor((view.y + size.h / view.scale) / span));
      for (let ty = y0; ty <= y1; ty++)
        for (let tx = x0; tx <= x1; tx++) {
          if (!sets[level].has(`${tx}/${ty}`)) continue;
          const tw = Math.min(T, w - tx * T) / ls;
          const th = Math.min(T, h - ty * T) / ls;
          tiles.push(
            <img
              key={`${level}/${tx}/${ty}`}
              src={`${base}/${level}/${tx}/${ty}.webp`}
              alt=""
              draggable={false}
              decoding="async"
              style={{
                left: Math.round((tx * span - view.x) * view.scale),
                top: Math.round((ty * span - view.y) * view.scale),
                width: Math.ceil(tw * view.scale) + 1,
                height: Math.ceil(th * view.scale) + 1,
                imageRendering: view.scale > 1.01 ? "pixelated" : "auto",
                zIndex: level,
              }}
            />
          );
        }
    }
  }

  const centre = (f) => zoomAt(f, size.w / 2, size.h / 2);

  const placeName = (r) => r.display_name.split(",").slice(0, 3).join(",");

  const goTo = (r) => {
    const x = geo.x0 + (Number(r.lon) - geo.lon0) * geo.kx;
    const y = geo.y0 - (Number(r.lat) - geo.lat0) * geo.ky;
    setPin({ x, y, name: placeName(r) });
    setResults(null);
    setStatus("idle");
    setView((v) => {
      const scale = Math.max(v.scale, 0.6);
      return clamp({ scale, x: x - size.w / scale / 2, y: y - size.h / scale / 2 });
    });
  };

  // Place lookup by OpenStreetMap's Nominatim, limited to the area the map covers. One request per submit.
  const search = async (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || !manifest) return;
    const dLon = manifest.width / 2 / geo.kx;
    const dLat = manifest.height / 2 / geo.ky;
    const box = [geo.lon0 - dLon, geo.lat0 + dLat, geo.lon0 + dLon, geo.lat0 - dLat];
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&bounded=1&viewbox=${box.join(",")}&q=${encodeURIComponent(q)}`;
    setStatus("loading");
    setResults(null);
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(String(res.status));
      const list = (await res.json()).filter(
        (r) => Math.abs(Number(r.lon) - geo.lon0) <= dLon && Math.abs(Number(r.lat) - geo.lat0) <= dLat
      );
      if (!list.length) setStatus("empty");
      else if (list.length === 1) goTo(list[0]);
      else {
        setResults(list);
        setStatus("idle");
      }
    } catch {
      setStatus("error");
    }
  };

  return (
    <div
      ref={boxRef}
      className="isomit-viewer"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(e) => {
        const p = local(e);
        zoomAt(2, p.x, p.y);
      }}
      role="application"
      aria-label={label}
    >
      {tiles}
      {pin && view && (
        <div
          className="isomit-pin"
          style={{ left: Math.round((pin.x - view.x) * view.scale), top: Math.round((pin.y - view.y) * view.scale) }}
          title={pin.name}
        />
      )}
      {geo && (
        <div
          className="isomit-search"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setResults(null);
              setStatus("idle");
            }
          }}
        >
          <form onSubmit={search} role="search">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a place or address"
              aria-label="Search a place or address on the map"
              autoComplete="off"
              enterKeyHint="search"
            />
            <button type="submit" disabled={status === "loading"}>
              {status === "loading" ? "…" : "Search"}
            </button>
          </form>
          {status === "empty" && <p className="isomit-search-note">No match inside this map.</p>}
          {status === "error" && <p className="isomit-search-note">Search is unavailable right now.</p>}
          {results && (
            <ul>
              {results.map((r) => (
                <li key={r.place_id}>
                  <button type="button" onClick={() => goTo(r)}>
                    {placeName(r)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(results || status !== "idle") && (
            <p className="isomit-search-credit">
              Search by{" "}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap
              </a>
            </p>
          )}
        </div>
      )}
      {!view && <p className="isomit-loading">Loading the map…</p>}
      <div className="isomit-zoom" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => centre(1.6)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => centre(1 / 1.6)} aria-label="Zoom out">
          −
        </button>
      </div>
    </div>
  );
}
