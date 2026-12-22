import type { Metadata } from 'next'
import '@lockin/tokens/css/themes/arena'
import '@lockin/react/styles.css'
import '@squilp/tokens/tokens.css'
import '@squilp/react/styles.css'
import '@volleyxp/react/styles.css'
import './globals.css'
import StyledComponentsRegistry from '../lib/StyledComponentsRegistry'
import { TRPCProvider } from '../lib/TRPCProvider'
import { AccountLink } from '../components/AccountLink'

export const metadata: Metadata = {
  title: 'Volley',
  description: 'Tournament bracket generator',
}

// Applies the saved color mode before first paint to avoid a theme flash. Lock In
// follows the device by itself when none is saved; Squilp needs it set.
const colorModeScript = `(function(){var r=document.documentElement,m;try{m=localStorage.getItem('ds-color-mode')}catch(e){}if(m==='light'||m==='dark'){r.dataset.theme=r.dataset.colorMode=m;return}var q=matchMedia('(prefers-color-scheme: dark)'),s=function(){r.dataset.colorMode=q.matches?'dark':'light'};s();q.addEventListener('change',s)})()`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorModeScript }} />
      </head>
      <body>
        <StyledComponentsRegistry>
          <TRPCProvider>
            <a className="skip-link" href="#main-content">Skip to main content</a>
            <AccountLink />
            {/* The one main landmark for every page; the skip link jumps here. */}
            <main id="main-content" tabIndex={-1}>{children}</main>
          </TRPCProvider>
        </StyledComponentsRegistry>
      </body>
    </html>
  )
}
