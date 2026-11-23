'use client';

// Access to the phone's native features when the site runs inside the Android app.
//
// The app loads this website, and Capacitor's bridge is injected into the page, but a plugin
// only becomes usable after the page registers it with @capacitor/core. In a normal browser
// everything here returns null/false and nothing from Capacitor is used.
//
// Plugin objects are Proxies that answer every property, including `then`. Returning one from
// an async function would make `await` treat it as a promise and hang, so callers get it
// wrapped: `const { plugin } = await nativePlugin('X')`.

const registered = new Map();

export function isNativeApp() {
  try {
    const cap = typeof window !== 'undefined' ? window.Capacitor : null;
    return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  } catch {
    return false;
  }
}

export async function nativePlugin(name) {
  if (!isNativeApp()) return { plugin: null };
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isPluginAvailable(name)) return { plugin: null };
    if (!registered.has(name)) registered.set(name, registerPlugin(name));
    return { plugin: registered.get(name) };
  } catch (error) {
    console.error('Native plugin ' + name + ' unavailable', error);
    return { plugin: null };
  }
}
