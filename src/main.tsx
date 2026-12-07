// Entry point: mounts the React app into <div id="root"> in index.html.
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './theme.css'

// A refresh starts at the top, so the door intro plays again.
history.scrollRestoration = 'manual'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
