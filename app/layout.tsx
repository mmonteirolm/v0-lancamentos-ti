import { Analytics } from '@vercel/analytics/next'
import { Barlow_Semi_Condensed } from 'next/font/google'
import type { Metadata, Viewport } from 'next'

const narrow = Barlow_Semi_Condensed({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-narrow',
})
import './globals.css'

export const metadata: Metadata = {
  title: 'Lançamentos TI | Controle mensal',
  description: 'Controle mensal de notas fiscais, pedidos, fornecedores e vencimentos.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eaf1f6' },
    { media: '(prefers-color-scheme: dark)', color: '#0c141d' },
  ],
}

const themeInitScript = `(function(){try{var saved=localStorage.getItem('lancamentos-ti-theme');var dark=saved?saved==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(dark)document.documentElement.classList.add('dark');}catch(e){}})();`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className={`${narrow.variable} bg-background`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
