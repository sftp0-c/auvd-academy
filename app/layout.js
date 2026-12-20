import './globals.css';

const bp = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');

export const metadata = {
  title: 'Академия УВД · Таганский округ',
  description: 'Обучение, экзамены, шпаргалка НПА и материалы Академии УВД Таганского округа RMRP',
  icons: {
    icon: `${bp}/icon.svg`,
    apple: `${bp}/icon.svg`,
  },
  appleWebApp: {
    capable: true,
    title: 'Академия УВД',
    statusBarStyle: 'black-translucent',
  },
};

export const viewport = {
  themeColor: '#0f172a',
};

const THEME_INIT = `try{if(localStorage.getItem('auvd-theme')==='dark')document.documentElement.setAttribute('data-theme','dark');}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
