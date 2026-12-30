import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { scrubStoredCredentials } from './services/repoUrl'

// 화면이 URL 을 읽기 전에 정리한다.
scrubStoredCredentials(window)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)