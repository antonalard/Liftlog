// No third-party frame or player is created until an actual ID/URL is configured.
export function youtubeId(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  const valid = id => /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  if (valid(input)) return input;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be') return valid(url.pathname.split('/')[1]);
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) return null;
    if (url.pathname === '/watch') return valid(url.searchParams.get('v'));
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length === 2 && ['embed', 'shorts', 'live'].includes(parts[0])) return valid(parts[1]);
  } catch { /* Missing or malformed configuration leaves the static page intact. */ }
  return null;
}

export function verifiedImage(item, configUrl) {
  if (!item || item.verified !== true || item.kind !== 'gameplay' || !item.provenance || !item.alt || !item.caption) return null;
  if (!Number.isInteger(item.width) || !Number.isInteger(item.height) || item.width <= 0 || item.height <= 0) return null;
  try {
    const source = new URL(item.src, configUrl);
    const base = new URL('.', configUrl);
    if (source.origin !== base.origin || !source.pathname.startsWith(base.pathname) || !/\.(webp|avif|png|jpe?g)$/i.test(source.pathname)) return null;
    return { ...item, src: source.href };
  } catch { return null; }
}

export async function initializeMedia(root = document) {
  for (const section of root.querySelectorAll('[data-game-media]')) {
    if (section.dataset.mediaInitialized) continue;
    section.dataset.mediaInitialized = 'true';
    try {
      const configUrl = new URL(section.dataset.config, section.ownerDocument.baseURI);
      const response = await fetch(configUrl);
      if (!response.ok) continue;
      const config = await response.json();
      if (config.project !== section.dataset.gameTitle) continue;
      const doc = section.ownerDocument;
      const gallery = section.querySelector('.verified-gallery');
      const images = (Array.isArray(config.gameplay) ? config.gameplay : []).map(item => verifiedImage(item, configUrl)).filter(Boolean);
      for (const item of images) {
        const figure = doc.createElement('figure');
        const image = doc.createElement('img');
        image.src = item.src; image.alt = item.alt;
        image.width = item.width; image.height = item.height;
        image.loading = 'lazy'; image.decoding = 'async';
        const caption = doc.createElement('figcaption');
        caption.textContent = 'Gameplay · ' + item.caption;
        figure.append(image, caption); gallery.append(figure);
      }
      if (images.length) section.querySelector('[data-gameplay-status]')?.remove();
      const id = youtubeId(config.youtube);
      if (id) {
        const video = doc.createElement('div'); video.className = 'project-video';
        const title = doc.createElement('h3'); title.textContent = 'Watch ' + config.project;
        const frame = doc.createElement('iframe');
        frame.src = 'https://www.youtube-nocookie.com/embed/' + id;
        frame.title = config.project + ' — YouTube video';
        frame.loading = 'lazy'; frame.allowFullscreen = true;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.allow = 'encrypted-media; picture-in-picture; fullscreen';
        video.append(title, frame); section.append(video);
      }
    } catch { /* Keep the complete static fallback, including absent-media status. */ }
  }
}

if (typeof document !== 'undefined') initializeMedia();
