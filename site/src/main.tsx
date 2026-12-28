import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The fonts come with the site, so opening it sends nothing to a font service. Only the weights in use.
import '@fontsource/ibm-plex-sans-hebrew/hebrew-400.css'
import '@fontsource/ibm-plex-sans-hebrew/hebrew-600.css'
import '@fontsource/ibm-plex-sans-hebrew/hebrew-700.css'
import '@fontsource/ibm-plex-sans-hebrew/latin-400.css'
import '@fontsource/ibm-plex-sans-hebrew/latin-600.css'
import '@fontsource/ibm-plex-sans-hebrew/latin-700.css'
import '@fontsource/suez-one/hebrew-400.css'
import '@fontsource/suez-one/latin-400.css'
import './index.css'
import './theme.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
