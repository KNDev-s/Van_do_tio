import { useEffect, useState } from 'react';

export const RADIUS = 100; // metros para perguntar
export const REARM = 200;  // só pergunta de novo depois de se afastar isto
export type Point = { lat: number; lng: number; accuracy: number };

export function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
const toPoint = (p: GeolocationPosition): Point => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
export const currentPoint = () => new Promise<Point>((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('Este aparelho não informa a localização.'));
  navigator.geolocation.getCurrentPosition(p => resolve(toPoint(p)), () => reject(new Error('Não consegui a localização. Libere o acesso no navegador.')), { enableHighAccuracy: true, timeout: 15000 });
});
// Acompanha a posição só enquanto a tela está aberta e mantém o celular aceso. Nada é enviado ao servidor.
export function useWatch(active: boolean) {
  const [point, setPoint] = useState<Point | null>(null); const [error, setError] = useState('');
  useEffect(() => {
    if (!active) { setPoint(null); setError(''); return; }
    if (!navigator.geolocation) { setError('Este aparelho não informa a localização.'); return; }
    const id = navigator.geolocation.watchPosition(p => { setPoint(toPoint(p)); setError(''); },
      () => setError('Sem localização. Libere o acesso no navegador.'), { enableHighAccuracy: true, maximumAge: 5000 });
    let lock: { release: () => Promise<void> } | undefined; let stopped = false;
    const awake = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const next = await navigator.wakeLock?.request('screen'); if (stopped) void next?.release(); else lock = next; } catch { /* sem suporte: a tela pode apagar */ }
    };
    void awake(); document.addEventListener('visibilitychange', awake);
    return () => { stopped = true; navigator.geolocation.clearWatch(id); document.removeEventListener('visibilitychange', awake); void lock?.release(); };
  }, [active]);
  return { point, error };
}
