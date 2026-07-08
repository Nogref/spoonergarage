'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { STOP_META, type TripData } from '@/lib/trip-types';

export default function TripMap({ data }: { data: TripData }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !ref.current || mapRef.current) return;
      const map = L.map(ref.current, { scrollWheelZoom: true });
      mapRef.current = map;
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© OpenStreetMap contributors',
      }).addTo(map);

      if (data.routeOutbound.length > 1) L.polyline(data.routeOutbound as any, { color: '#F5A623', weight: 3, opacity: 0.85 }).addTo(map);
      if (data.routeHome.length > 1) L.polyline(data.routeHome as any, { color: '#8aa0b4', weight: 3, opacity: 0.7, dashArray: '8,8' }).addTo(map);

      data.stops.forEach((s) => {
        const color = STOP_META[s.type]?.color || '#888';
        const m = L.circleMarker([s.lat, s.lng], {
          radius: s.type === 'park' || s.type === 'home' ? 9 : 7,
          fillColor: color, color: '#fff', weight: 2, opacity: 1, fillOpacity: 0.95,
        }).addTo(map);
        const tag = s.tag ? `<span style="display:inline-block;font-size:10px;font-weight:700;padding:1px 8px;border-radius:10px;color:#fff;background:${color};margin-bottom:6px">${s.tag}</span><br>` : '';
        const warn = s.warn ? `<span style="color:#c25a10;font-weight:600">⚠️ ${s.warn}</span><br>` : '';
        const approx = s.approx ? `<br><small style="color:#888">approx pin — verify on FreeRoam/Campendium</small>` : '';
        m.bindPopup(`<h3 style="margin:0 0 5px;font-size:13.5px">${s.name}</h3>${tag}${warn}${s.body}${approx}`);
      });

      const pts = data.routeOutbound.length ? data.routeOutbound : data.stops.map((s) => [s.lat, s.lng]);
      if (pts.length) map.fitBounds(L.latLngBounds(pts as any).pad(0.12));
      else map.setView([39, -108], 5);
      setTimeout(() => map.invalidateSize(), 80);
    })();

    return () => {
      cancelled = true;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  }, [data]);

  return <div ref={ref} className="h-[70vh] w-full rounded-2xl border border-white/5" style={{ background: '#1a2530' }} />;
}
