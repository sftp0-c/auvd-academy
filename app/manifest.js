export default function manifest() {
  const bp = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
  const root = bp || '/';
  return {
    name: 'Академия УВД · Таганский округ',
    short_name: 'Академия УВД',
    description: 'Учебный портал, шпаргалка НПА, экзамены и Атлас УВД по ЦАО (RMRP)',
    start_url: root,
    scope: root,
    display: 'standalone',
    background_color: '#0f172a',
    theme_color: '#0f172a',
    lang: 'ru',
    prefer_related_applications: false,
    icons: [
      {
        src: `${bp}/icon.svg`,
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any maskable',
      },
    ],
  };
}
