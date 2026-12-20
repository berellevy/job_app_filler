import { createRoot } from 'react-dom/client'
import React from 'react'
import { App } from './App'

const rootel = document.createElement('div')
document.body.appendChild(rootel)
createRoot(rootel).render(<App />)
