'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Check, Loader2 } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { STOP_META, routedStops, jeepBases, jeepStopsForBase, RV_LINE_COLOR, JEEP_LINE_COLOR, type TripData } from '@/lib/trip-types';

const RV_COLOR = RV_LINE_COLOR;   // amber
const JEEP_COLOR = JEEP_LINE_COLOR; // cyan

function lon2tile(lon: number, z: number) { return Math.floor(((lon + 180) / 360) * 2 ** z); }
function lat2tile(lat: number, z: number) {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

type Show = 'both' | 'rv' | 'jeep';

/** Build the RV and Jeep route lines as layer groups (cached road geometry, or dashed straight-line fallback). */
function buildRouteLayers(L: any, data: TripData) {
  const rv = L.layerGroup();
  if (data.routeGeometry && data.routeGeometry.length > 1) {
    L.polyline(data.routeGeometry as [number, number][], { color: RV_COLOR, weight: 4, opacity: 0.9 }).addTo(rv);
    for (const c of data.routeConnectors || []) L.polyline(c, { color: RV_COLOR, weight: 2, opacity: 0.8, dashArray: '2,6' }).addTo(rv);
  } else {
    const routed = routedStops(data.stops);
    if (routed.length > 1) {
      L.polyline(routed.map((s) => [s.lat, s.lng]), { color: RV_COLOR, weight: 3, opacity: 0.8, dashArray: '3,7' }).addTo(rv);
      const home = data.stops.find((s) => s.type === 'home');
      const last = routed[routed.length - 1];
      if (home && (home.lat !== last.lat || home.lng !== last.lng)) {
        L.polyline([[last.lat, last.lng], [home.lat, home.lng]], { color: '#8aa0b4', weight: 3, opacity: 0.7, dashArray: '8,8' }).addTo(rv);
      }
    }
  }

  // Wrangler: one line per base-camp day-trip loop.
  const jeep = L.layerGroup();
  const groups = data.routeJeepGroups || [];
  if (groups.length) {
    for (const g of groups) {
      if (g.geometry && g.geometry.length > 1) L.polyline(g.geometry as [number, number][], { color: JEEP_COLOR, weight: 3, opacity: 0.9 }).addTo(jeep);
      for (const c of g.connectors || []) L.polyline(c, { color: JEEP_COLOR, weight: 2, opacity: 0.8, dashArray: '2,6' }).addTo(jeep);
    }
  } else {
    // Fallback before calculating: dashed straight base → its jeep stops → back to base, per base.
    for (const base of jeepBases(data.stops)) {
      const kids = jeepStopsForBase(data.stops, base.id);
      const loop = [base, ...kids, base].map((s) => [s.lat, s.lng] as [number, number]);
      if (loop.length > 2) L.polyline(loop, { color: JEEP_COLOR, weight: 2.5, opacity: 0.75, dashArray: '3,7' }).addTo(jeep);
    }
  }
  return { rv, jeep };
}

export default function TripMap({ data }: { data: TripData }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const layersRef = useRef<{ rv: any; jeep: any } | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'done'>('idle');
  const [pct, setPct] = useState(0);
  const [show, setShow] = useState<Show>('both');

  const hasJeep = !!(data.routeJeepGroups?.length) || jeepBases(data.stops).length > 0;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !ref.current || mapRef.current) return;
      const map = L.map(ref.current, { scrollWheelZoom: true });
      mapRef.current = map;
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap contributors' }).addTo(map);

      // Set the view FIRST — the vector renderer needs pixel bounds before any line or marker is added,
      // otherwise Leaflet throws inside _clipPoints ("cannot read 'min'").
      const fitPts = data.stops.map((s) => [s.lat, s.lng]);
      if (fitPts.length) map.fitBounds(L.latLngBounds(fitPts as any).pad(0.12));
      else map.setView([39, -108], 5);

      const layers = buildRouteLayers(L, data);
      layersRef.current = layers;
      if (show === 'both' || show === 'rv') layers.rv.addTo(map);
      if (show === 'both' || show === 'jeep') layers.jeep.addTo(map);

      data.stops.forEach((s) => {
        const color = STOP_META[s.type]?.color || '#888';
        const m = L.circleMarker([s.lat, s.lng], { radius: s.type === 'park' || s.type === 'home' ? 9 : 7, fillColor: color, color: '#fff', weight: 2, opacity: 1, fillOpacity: 0.95 }).addTo(map);
        const tag = s.tag ? `<span style="display:inline-block;font-size:10px;font-weight:700;padding:1px 8px;border-radius:10px;color:#fff;background:${color};margin-bottom:6px">${s.tag}</span><br>` : '';
        const warn = s.warn ? `<span style="color:#c25a10;font-weight:600">⚠️ ${s.warn}</span><br>` : '';
        const approx = s.approx ? `<br><small style="color:#888">approx pin — verify on FreeRoam/Campendium</small>` : '';
        m.bindPopup(`<h3 style="margin:0 0 5px;font-size:13.5px">${s.name}</h3>${tag}${warn}${s.body}${approx}`);
      });
      setTimeout(() => map.invalidateSize(), 80);
    })();
    return () => { cancelled = true; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } layersRef.current = null; };
  }, [data]);

  // Toggle route visibility without rebuilding the whole map.
  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;
    const sync = (layer: any, on: boolean) => {
      if (!layer) return;
      try {
        if (on && !map.hasLayer(layer)) layer.addTo(map);
        else if (!on && map.hasLayer(layer)) map.removeLayer(layer);
      } catch { /* map torn down mid-toggle */ }
    };
    sync(layers.rv, show === 'both' || show === 'rv');
    sync(layers.jeep, show === 'both' || show === 'jeep');
  }, [show]);

  async function saveOffline() {
    const pts = data.stops.map((s) => [s.lat, s.lng] as [number, number]);
    if (!pts.length) return;
    const lats = pts.map((p) => p[0]); const lngs = pts.map((p) => p[1]);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const urls: string[] = [];
    for (let z = 5; z <= 9; z++) {
      const x0 = lon2tile(minLng, z), x1 = lon2tile(maxLng, z);
      const y0 = lat2tile(maxLat, z), y1 = lat2tile(minLat, z);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const s = ['a', 'b', 'c'][(x + y) % 3];
        urls.push(`https://${s}.tile.openstreetmap.org/${z}/${x}/${y}.png`);
      }
      if (urls.length > 1500) break; // safety cap
    }
    setState('saving'); setPct(0);
    let done = 0;
    const queue = urls.slice();
    async function worker() {
      while (queue.length) {
        const u = queue.shift()!;
        try { await fetch(u, { mode: 'no-cors' }); } catch {}
        done++;
        if (done % 10 === 0 || done === urls.length) setPct(Math.round((done / urls.length) * 100));
      }
    }
    await Promise.all(Array.from({ length: 6 }, worker));
    setState('done');
  }

  const chip = (k: Show, label: string, dot?: string) => (
    <button
      onClick={() => setShow(k)}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${show === k ? 'bg-ink-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'}`}
    >
      {dot && <span className="h-2 w-4 rounded-full" style={{ background: dot }} />}{label}
    </button>
  );

  return (
    <div className="relative">
      <div ref={ref} className="h-[70vh] w-full rounded-2xl border border-white/5" style={{ background: '#1a2530' }} />

      {hasJeep && (
        <div className="absolute bottom-4 left-3 z-[1000] flex items-center gap-0.5 rounded-lg bg-ink-950/85 p-1 shadow-card backdrop-blur">
          {chip('both', 'Both')}
          {chip('rv', 'RV', RV_COLOR)}
          {chip('jeep', 'Jeep', JEEP_COLOR)}
        </div>
      )}

      <button
        onClick={saveOffline}
        disabled={state === 'saving'}
        className="absolute right-3 top-3 z-[1000] inline-flex items-center gap-1.5 rounded-lg bg-ink-950/85 px-3 py-2 text-xs font-semibold text-slate-100 shadow-card backdrop-blur hover:bg-ink-900"
      >
        {state === 'idle' && <><Download className="h-3.5 w-3.5 text-amber" /> Save for offline</>}
        {state === 'saving' && <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Caching… {pct}%</>}
        {state === 'done' && <><Check className="h-3.5 w-3.5 text-good" /> Saved for offline</>}
      </button>
    </div>
  );
}
