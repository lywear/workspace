import { createRoot } from 'react-dom/client'
import { applyLanguage, readLanguage } from './language'
import App from './App'
import './styles.css'

applyLanguage(readLanguage())
createRoot(document.getElementById('root')!).render(<App />)
