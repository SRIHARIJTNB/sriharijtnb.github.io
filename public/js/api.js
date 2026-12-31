// Talks to the backend. Without one (for example on GitHub Pages) the site still works from data/projects.json.
let live = false;
export const isLive = () => live;

export async function loadProjects() {
  try {
    const res = await fetch('api/projects', { signal: AbortSignal.timeout(5000) });
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      const list = await res.json();
      if (Array.isArray(list) && list.length) {
        live = true;
        return list;
      }
    }
  } catch {}
  return (await fetch('data/projects.json')).json();
}

export async function call(path, method = 'POST', data) {
  const res = await fetch(`api/${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
  return out;
}
