import type { Metadata, Viewport } from 'next'
import { Geist, Instrument_Serif } from 'next/font/google'
import './globals.css'
import { OfflineSupport } from './offline-support'
import { RefreshAllBanner } from './refresh-all-banner'
import { RefreshAllProvider } from './refresh-all-context'
import { TabBar } from './tab-bar'
import { TimeZoneCookie } from './time-zone-cookie'
import { ToastProvider } from './ui/toast'

const geist = Geist({
  variable: '--font-geist',
  subsets: ['latin'],
})

const instrumentSerif = Instrument_Serif({
  variable: '--font-instrument-serif',
  subsets: ['latin'],
  weight: '400',
})

export const metadata: Metadata = {
  title: 'TV Series Tracker',
  description: 'Track what you watch.',
  appleWebApp: {
    capable: true,
    title: 'TV Tracker',
    statusBarStyle: 'black-translucent',
  },
}

export const viewport: Viewport = {
  themeColor: '#191610',
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas font-sans text-primary">
        <ToastProvider>
          <RefreshAllProvider>
            <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-[calc(var(--tab-bar)+2rem)]">
              {children}
            </div>
            <TabBar />
            <RefreshAllBanner />
          </RefreshAllProvider>
        </ToastProvider>
        <TimeZoneCookie />
        <OfflineSupport />
      </body>
    </html>
  )
}
