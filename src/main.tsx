import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// Mercado Pago vuelve a ?pedido=<id>. Se pasa al router por hash y se limpia la URL.
const pedido = new URLSearchParams(location.search).get('pedido')
if (pedido && /^[0-9a-f-]{36}$/i.test(pedido)) {
  history.replaceState(null, '', `${location.pathname}#/pedidos?id=${pedido}`)
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
