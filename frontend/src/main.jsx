import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { ProveedorGranja } from './estado/GranjaContext.jsx'
import './estilos.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ProveedorGranja>
      <App />
    </ProveedorGranja>
  </StrictMode>,
)
