'use client';

// Downloads a file from our own API. In a normal browser that is a plain link click.
// Inside the Android app (Capacitor) the WebView cannot save downloads, so the file is
// written to the app's storage and the Android share sheet opens — save it to Files/Drive,
// send it on WhatsApp, or open it in Sheets/Excel.

function isNativeApp() {
  return typeof window !== 'undefined' && !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}

function filenameFrom(response, fallback) {
  const header = response.headers.get('Content-Disposition') || '';
  const match = header.match(/filename="?([^";]+)"?/i);
  return match ? match[1] : fallback;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function downloadFile(url, fallbackName = 'nids-export.csv') {
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status === 401) {
    window.location.assign('/login?next=' + encodeURIComponent(window.location.pathname));
    return;
  }
  if (!response.ok) {
    let message = 'Could not prepare the download. Please try again.';
    try {
      message = (await response.json()).error || message;
    } catch {}
    throw new Error(message);
  }
  const name = filenameFrom(response, fallbackName);
  const blob = await response.blob();

  if (isNativeApp()) {
    const plugins = window.Capacitor.Plugins || {};
    const { Filesystem, Share } = plugins;
    if (!Filesystem || !Share) throw new Error('Update the app to download files.');
    const data = await blobToBase64(blob);
    const saved = await Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
    await Share.share({ title: name, url: saved.uri, dialogTitle: 'Save or share ' + name });
    return;
  }

  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}
