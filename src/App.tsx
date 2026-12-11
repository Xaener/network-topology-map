import Topology from './components/Topology'
import Details from './components/Details'
import { MoonIcon, SunIcon } from './components/icons'
import { useTheme } from './theme'
import { useHashRoute } from './useHashRoute'
import './App.css'

export default function App() {
  const route = useHashRoute()
  const { theme, toggle } = useTheme()
  return (
    <div className="app">
      <header className="app-head">
        <div>
          <h1>Network Topology Map</h1>
          <p>
            Demo with a made-up network. Hover a switch to trace its path to the core, search for a device, or click a card for
            its details. Status and traffic are simulated and change every 30 seconds.
          </p>
        </div>
        <button className="theme-btn" onClick={toggle} title={theme === 'dark' ? 'Light theme' : 'Dark theme'} aria-label="Switch theme">
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </header>
      <main className="topology-page">
        <Topology showAccessLayer />
      </main>
      <Details route={route} />
    </div>
  )
}
