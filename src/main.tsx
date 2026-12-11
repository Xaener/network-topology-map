import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme.css'
import App from './App'
import { applyTheme } from './theme'

applyTheme() // before the first render, so a light-mode user never sees a dark flash

// Lexend from Google Fonts, added here so a slow fonts.googleapis.com never holds up the first paint.
const font = document.createElement('link')
font.rel = 'stylesheet'
font.crossOrigin = 'anonymous' // lets the PNG export read the font's rules and embed it
font.href = 'https://fonts.googleapis.com/css2?family=Lexend:wght@300;400;500;600&display=swap'
document.head.appendChild(font)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
