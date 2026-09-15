// One fetch helper for every page, so error handling looks the same everywhere.
export async function api(url, options = {}) {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (!response.ok) {
    throw new Error((data && data.error) || 'Something went wrong. Please try again.');
  }

  return data;
}
