import './globals.css';

export const metadata = {
  title: 'Академия УВД · Таганский округ',
  description: 'Обучение, экзамены и материалы Академии УВД Таганского округа RMRP',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
