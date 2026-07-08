import type { Metadata, Viewport } from 'next'
import { Geist, Instrument_Serif } from 'next/font/google'
import './globals.css'
import { RefreshAllBanner } from './refresh-all-banner'
import { RefreshAllProvider } from './refresh-all-context'
import { TabBar } from './tab-bar'

const geist = Geist({
  variable: '--font-geist',
  subsets: ['latin'],
})

const instrumentSerif = Instrument_Serif({
  variable: '--font-instrument-serif',
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
})

export const metadata: Metadata = {
  title: 'TV Series Tracker',
  description: 'Track what you watch.',
}

export const viewport: Viewport = {
  themeColor: '#191610',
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
      <body className="flex min-h-full flex-col bg-base font-sans text-primary">
        <RefreshAllProvider>
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-28">
            {children}
          </div>
          <TabBar />
          <RefreshAllBanner />
        </RefreshAllProvider>
      </body>
    </html>
  )
}
