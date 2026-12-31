import { Fredoka, Lilita_One } from 'next/font/google';
import './globals.css';

const body = Fredoka({ subsets: ['latin'], variable: '--font-body' });
const title = Lilita_One({ subsets: ['latin'], weight: '400', variable: '--font-title' });

export const metadata = {
  title: 'Adiviná · Juegos de cultura pop',
  description: 'Adivinen personajes de la cultura pop jugando en llamada.',
};

export const viewport = { themeColor: '#1b1040' };

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${body.variable} ${title.variable}`}>
      <body>
        <div className="blobs" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        {children}
      </body>
    </html>
  );
}
