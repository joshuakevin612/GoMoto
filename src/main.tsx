import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'

// No <StrictMode>: drei's <Scroll html> mounts its own React root, which StrictMode's
// double-mount breaks in development (overlay text disappears).
createRoot(document.getElementById('root')!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <App />
  </BrowserRouter>,
)
