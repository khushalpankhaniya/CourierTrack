import ReactDOM from 'react-dom/client'
import { StrictMode } from 'react'
import App from './App'
import { AppProviders } from './app/providers'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AppProviders>
    <StrictMode>
      <App />
    </StrictMode>
  </AppProviders>,
)
