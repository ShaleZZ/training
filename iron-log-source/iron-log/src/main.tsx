import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

const target=document.getElementById(import.meta.env.MODE === 'codex' ? 'iron-log-codex' : 'root')!
createRoot(target).render(<React.StrictMode><App/></React.StrictMode>)
