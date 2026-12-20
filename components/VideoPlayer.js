'use client';

import { useState } from 'react';
import { withBase } from '@/lib/basePath';

const HTTPS = ['https', '://'].join('');
const j = (...parts) => parts.join('.');

const HOST_VK = j('vk', 'com');
const HOST_VKV = j('vkvideo', 'ru');
const HOST_MVK = j('m', 'vk', 'com');
const HOST_RT = j('rutube', 'ru');
const HOST_YT = j('youtube', 'com');
const HOST_MYT = j('m', 'youtube', 'com');
const HOST_YTB = j('youtu', 'be');
const HOST_YTNC = j('youtube-nocookie', 'com');
const HOST_YTIMG = j('i', 'ytimg', 'com');

const POSTERS = {
  '5Zu-b-zHEIE': '/poster-0.jpg',
  nVpehkZuJvQ: '/poster-1.jpg',
  w3kzODethHE: '/poster-2.jpg',
};

export function parseVideoUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/\.(mp4|webm|mov|mkv)(?:[?#]|$)/i.test(trimmed)) {
    return {
      provider: 'direct',
      label: 'Видео',
      src: withBase(trimmed),
      poster: null,
    };
  }

  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');

  if (host === HOST_VK || host === HOST_VKV || host === HOST_MVK) {
    if (u.pathname === '/video_ext.php' && u.searchParams.get('oid') && u.searchParams.get('id')) {
      const oid = u.searchParams.get('oid');
      const id = u.searchParams.get('id');
      const hash = u.searchParams.get('hash') || '';
      const q = `oid=${encodeURIComponent(oid)}&id=${encodeURIComponent(id)}${hash ? `&hash=${encodeURIComponent(hash)}` : ''}&hd=2&autoplay=1`;
      return { provider: 'vk', label: 'VK Видео', embedUrl: `${HTTPS}${HOST_VK}/video_ext.php?${q}`, poster: null };
    }
    const m = u.pathname.match(/\/(?:video|clip)(-?\d+)_(\d+)/);
    if (m) {
      const q = `oid=${encodeURIComponent(m[1])}&id=${encodeURIComponent(m[2])}&hd=2&autoplay=1`;
      return { provider: 'vk', label: 'VK Видео', embedUrl: `${HTTPS}${HOST_VK}/video_ext.php?${q}`, poster: null };
    }
  }

  if (host === HOST_RT) {
    const m = u.pathname.match(/\/(?:video|play\/embed|shorts)(?:\/private)?\/([a-f0-9]{16,64})/i);
    if (m) {
      const p = u.searchParams.get('p');
      const q = p ? `?p=${encodeURIComponent(p)}` : '';
      return {
        provider: 'rutube',
        label: 'Rutube',
        embedUrl: `${HTTPS}${HOST_RT}/play/embed/${m[1]}${q}`,
        poster: null,
      };
    }
  }

  if (host === HOST_YT || host === HOST_MYT || host === HOST_YTB || host === HOST_YTNC) {
    let vid = null;
    if (host === HOST_YTB) {
      vid = u.pathname.slice(1).split('/')[0];
    } else if (u.pathname === '/watch') {
      vid = u.searchParams.get('v');
    } else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/);
      if (m) vid = m[1];
    }
    if (vid && /^[\w-]{11}$/.test(vid)) {
      return {
        provider: 'youtube',
        id: vid,
        label: 'YouTube',
        embedUrl: `${HTTPS}www.${HOST_YTNC}/embed/${vid}?autoplay=1`,
        poster: POSTERS[vid] ? withBase(POSTERS[vid]) : `${HTTPS}${HOST_YTIMG}/vi/${vid}/hqdefault.jpg`,
      };
    }
  }

  return null;
}

export default function VideoPlayer({ url, title, cover }) {
  const [play, setPlay] = useState(false);
  const parsed = parseVideoUrl(url);
  if (!parsed) return null;

  const fallbackPoster = withBase('/academy-home.jpg');
  const posterSrc = cover ? withBase(cover) : (parsed.poster || fallbackPoster);

  return (
    <div className="lecture-video">
      {play ? (
        parsed.provider === 'direct' ? (
          <video
            src={parsed.src}
            poster={posterSrc}
            controls
            autoPlay
            playsInline
            preload="metadata"
            style={{ width: '100%', height: '100%', background: '#000', borderRadius: 'inherit' }}
          />
        ) : (
          <iframe
            title={title}
            src={parsed.embedUrl}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
          />
        )
      ) : (
        <button className="lecture-preview" type="button" onClick={() => setPlay(true)} title={`Смотреть (${parsed.label})`}>
          <img
            src={posterSrc}
            alt={`Обложка: ${title}`}
            onError={e => {
              if (!e.currentTarget.src.includes('academy-home.jpg')) e.currentTarget.src = fallbackPoster;
            }}
          />
          <span className="play-badge"><span>▶</span></span>
          <span className="play-label">Смотреть · {parsed.label}</span>
        </button>
      )}
    </div>
  );
}
