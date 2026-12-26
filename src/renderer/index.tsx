import { createRoot } from 'react-dom/client'
import { applyTheme } from './theme'
import { App } from './App'
import './styles/global.css'
import './styles/layout.css'

applyTheme(document.documentElement)
createRoot(document.getElementById('root')!).render(<App />)
