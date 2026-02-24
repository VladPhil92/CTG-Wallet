import React from 'react'
import ReactDOM from 'react-dom/client'
import './i18n' // i18next init — must run before App renders
import App from './App'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
