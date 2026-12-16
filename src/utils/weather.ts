/**
 * Real local weather for the KinSys shell (1.4.0).
 *
 * Source: Open-Meteo — free, no API key, no account (respects Michael's
 * no-paid-API rule). Location comes from the shell's last-known coarse
 * location; when the phone can't provide one, weather is simply absent
 * (the home screen shows no weather rather than a canned city).
 *
 * Outside the native shell there is no location, so this returns null
 * and the authored preview keeps its placeholder text.
 */
import { useEffect, useState } from 'react';
import { isNativeShell, nativeGetCoarseLocation } from './nativeBridge';

export type WeatherCondition =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'fog'
  | 'rain'
  | 'snow'
  | 'storm';

export interface WeatherNow {
  tempF: number;
  feelsLike?: number;
  humidity?: number;
  uv?: number;
  condition: WeatherCondition;
  isDay: boolean;
  /** Short label for the home header, e.g. "Bellevue 46°" is composed by
   *  the caller; this is the condition word ("Clear", "Rain"…). */
  label: string;
}

const LOC_CACHE_KEY = 'kinsys.weather.loc';
const NOW_CACHE_KEY = 'kinsys.weather.now';
const LOC_TTL_MS = 6 * 60 * 60 * 1000;
const NOW_TTL_MS = 15 * 60 * 1000;

function conditionForCode(code: number): { condition: WeatherCondition; label: string } {
  if (code === 0) return { condition: 'clear', label: 'Clear' };
  if (code === 1 || code === 2) return { condition: 'partly', label: 'Partly cloudy' };
  if (code === 3) return { condition: 'cloudy', label: 'Cloudy' };
  if (code === 45 || code === 48) return { condition: 'fog', label: 'Fog' };
  if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86)
    return { condition: 'snow', label: 'Snow' };
  if (code === 95 || code === 96 || code === 99) return { condition: 'storm', label: 'Storms' };
  return { condition: 'rain', label: 'Rain' };
}

function readCache<T>(key: string, ttl: number): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; value: T };
    if (Date.now() - parsed.at > ttl) return null;
    return parsed.value;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Storage unavailable — weather just refetches next time.
  }
}

async function fetchWeatherNow(): Promise<WeatherNow | null> {
  const cachedNow = readCache<WeatherNow>(NOW_CACHE_KEY, NOW_TTL_MS);
  if (cachedNow) return cachedNow;

  let loc = readCache<{ lat: number; lon: number }>(LOC_CACHE_KEY, LOC_TTL_MS);
  if (!loc) {
    loc = nativeGetCoarseLocation();
    if (loc) writeCache(LOC_CACHE_KEY, loc);
  }
  if (!loc) return null;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat.toFixed(4)}` +
      `&longitude=${loc.lon.toFixed(4)}` +
      `&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,uv_index&temperature_unit=fahrenheit&forecast_days=1`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; is_day?: number; apparent_temperature?: number; relative_humidity_2m?: number; uv_index?: number };
    };
    const current = data.current;
    if (!current || typeof current.temperature_2m !== 'number') return null;
    const { condition, label } = conditionForCode(Number(current.weather_code ?? 0));
    const now: WeatherNow = {
      tempF: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      uv: current.uv_index,
      condition,
      isDay: current.is_day !== 0,
      label,
    };
    writeCache(NOW_CACHE_KEY, now);
    return now;
  } catch {
    return null;
  }
}

/**
 * Live local weather for the home screen. Null when disabled, outside
 * the shell, or when no location/weather is available — callers render
 * nothing rather than a placeholder.
 */
export function useLocalWeather(enabled: boolean): WeatherNow | null {
  const [weather, setWeather] = useState<WeatherNow | null>(null);

  useEffect(() => {
    if (!enabled || !isNativeShell()) {
      setWeather(null);
      return;
    }
    let cancelled = false;
    const load = async () => {
      const now = await fetchWeatherNow();
      if (!cancelled) setWeather(now);
    };
    load();
    const timer = window.setInterval(load, NOW_TTL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled]);

  return weather;
}
