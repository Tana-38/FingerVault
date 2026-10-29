// Entry point: mounts the React app into <div id="root"> in index.html.
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './placeholder.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
