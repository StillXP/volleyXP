import type { Metadata } from 'next'
import '@squilp/tokens/tokens.css'
import '@squilp/react/styles.css'
import '@volleyxp/react/styles.css'
import './fonts.css'
import './globals.css'
import { TRPCProvider } from '../lib/TRPCProvider'
import { AppHeader } from '../components/AppHeader'

export const metadata: Metadata = {
  title: 'VolleyXP',
  description: 'Run volleyball tournaments with live brackets',
}

// Applies the saved color mode before first paint to avoid a theme flash. With none saved
// it follows the device, also when that changes.
const colorModeScript = `(function(){var q=matchMedia('(prefers-color-scheme: dark)'),s=function(){var m;try{m=localStorage.getItem('ds-color-mode')}catch(e){}document.documentElement.dataset.colorMode=m==='light'||m==='dark'?m:q.matches?'dark':'light'};s();q.addEventListener('change',s)})()`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorModeScript }} />
      </head>
      <body>
        <TRPCProvider>
          <a className="skip-link" href="#main-content">Skip to main content</a>
          <AppHeader />
          {/* The one main landmark for every page; the skip link jumps here. */}
          <main id="main-content" tabIndex={-1}>{children}</main>
        </TRPCProvider>
      </body>
    </html>
  )
}
