'use client';

// Downloads a file from our own API. In a normal browser that is a plain link click.
// Inside the Android app (Capacitor) the WebView cannot save downloads, so the file is
// written to the app's storage and the Android share sheet opens — save it to Files/Drive,
// send it on WhatsApp, or open it in Sheets/Excel.

import { isNativeApp, nativePlugin } from '@/lib/native';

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

// Fetches one file as { name, blob }, or null when the login has expired (the page then
// moves to the login screen).
async function fetchFile(url, fallbackName, cache = 'no-store') {
  const response = await fetch(url, { cache });
  if (response.status === 401) {
    window.location.assign('/login?next=' + encodeURIComponent(window.location.pathname));
    return null;
  }
  if (!response.ok) {
    let message = 'Could not prepare the download. Please try again.';
    try {
      message = (await response.json()).error || message;
    } catch {}
    throw new Error(message);
  }
  return { name: filenameFrom(response, fallbackName), blob: await response.blob() };
}

async function saveInApp(files) {
  const { plugin: Filesystem } = await nativePlugin('Filesystem');
  const { plugin: Share } = await nativePlugin('Share');
  if (!Filesystem || !Share) throw new Error('Update the app to download files.');
  const uris = [];
  for (const { name, blob } of files) {
    const saved = await Filesystem.writeFile({ path: name, data: await blobToBase64(blob), directory: 'CACHE' });
    uris.push(saved.uri);
  }
  const title = files.length === 1 ? files[0].name : files.length + ' files';
  try {
    await Share.share({ title, files: uris, dialogTitle: 'Save or share ' + title });
  } catch (error) {
    // Closing the share sheet without picking anything is not a failure.
    if (!/cancel/i.test(String(error && error.message))) throw error;
  }
}

async function saveInBrowser(files) {
  for (let i = 0; i < files.length; i += 1) {
    // Browsers drop downloads that start at the same instant.
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, 400));
    const href = URL.createObjectURL(files[i].blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = files[i].name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  }
}

const save = (files) => (isNativeApp() ? saveInApp(files) : saveInBrowser(files));

export async function downloadFile(url, fallbackName = 'nids-export.csv') {
  const file = await fetchFile(url, fallbackName);
  if (file) await save([file]);
}

// Order photos: [{ src, number }] → "Priya-photo-1.jpg". In the app several photos go into
// one share sheet. Photos never change, so the copy the viewer already loaded is reused.
export async function downloadPhotos(photos, title) {
  const base = String(title || '').replace(/[\\/:*?"<>|%#\s]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60) || 'order';
  const files = [];
  for (const photo of photos) {
    const file = await fetchFile(photo.src, '', 'default');
    if (!file) return;
    const ext = { 'image/png': '.png', 'image/webp': '.webp' }[file.blob.type] || '.jpg';
    files.push({ name: base + '-photo-' + photo.number + ext, blob: file.blob });
  }
  await save(files);
}
