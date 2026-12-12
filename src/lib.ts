import { createClient, type Session } from '@supabase/supabase-js'
import { useEffect, useState, useSyncExternalStore } from 'react'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
})

export const imageUrl = (path: string | null) =>
  path ? `${url}/storage/v1/object/public/product-images/${encodeURIComponent(path)}` : null

export type Product = {
  id: string
  name: string
  description: string
  category: string
  price_cents: number
  stock: number
  image_path: string | null
  active: boolean
}

export const CATEGORIES: Record<string, string> = {
  consolas: 'Consolas',
  portatiles: 'Portátiles',
  arcade: 'Arcade',
  controles: 'Controles',
  accesorios: 'Accesorios',
}

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
export const money = (cents: number) => pesos.format(Math.round(cents / 100))

// Router por hash: GitHub Pages no reescribe rutas.
export function useRoute() {
  const [hash, setHash] = useState(() => location.hash || '#/')
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const [path, query = ''] = hash.slice(1).split('?')
  return { path: path || '/', params: new URLSearchParams(query) }
}
export const go = (to: string) => { location.hash = to }

// Sesión
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}
export const isAdmin = (s: Session | null | undefined) => s?.user.app_metadata?.role === 'admin'

// Carrito en el navegador: solo ids y cantidades. El precio lo pone la base.
export type CartLine = { product_id: string; quantity: number; name: string }
const CART_KEY = 'ficha.cart.v1'
let cart: CartLine[] = load()
const subs = new Set<() => void>()
function load(): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
    return Array.isArray(raw)
      ? raw.filter((l) => typeof l?.product_id === 'string' && Number.isInteger(l?.quantity)).slice(0, 10)
      : []
  } catch { return [] }
}
function save(next: CartLine[]) {
  cart = next
  localStorage.setItem(CART_KEY, JSON.stringify(cart))
  subs.forEach((f) => f())
}
export const cartStore = {
  add(p: { id: string; name: string }, qty: number) {
    const found = cart.find((l) => l.product_id === p.id)
    if (found) save(cart.map((l) => l.product_id === p.id ? { ...l, quantity: Math.min(10, l.quantity + qty) } : l))
    else if (cart.length < 10) save([...cart, { product_id: p.id, quantity: Math.min(10, qty), name: p.name }])
  },
  set(id: string, qty: number) {
    save(qty <= 0 ? cart.filter((l) => l.product_id !== id) : cart.map((l) => l.product_id === id ? { ...l, quantity: Math.min(10, qty) } : l))
  },
  clear() { save([]) },
}
export function useCart() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => cart)
}

export type Quote = {
  lines: { product_id: string; name: string | null; unit_price_cents: number | null; quantity: number; stock: number | null; available: boolean; line_cents: number }[]
  subtotal_cents: number
  discount_cents: number
  total_cents: number
  coupon: { code: string | null; status: 'none' | 'applied' | 'invalid' | 'login_required'; percent_off: number }
}
export async function quote(lines: CartLine[], coupon?: string) {
  const { data, error } = await supabase.rpc('quote', {
    items: lines.map(({ product_id, quantity }) => ({ product_id, quantity })),
    coupon: coupon || null,
  })
  if (error) throw error
  return data as Quote
}

// Mensajes para la persona: nunca el error crudo de la base.
export function friendly(e: unknown): string {
  const m = (e as { message?: string })?.message ?? ''
  if (m.includes('address required')) return 'Completá tu dirección en Mi cuenta para poder comprar.'
  if (m.includes('out of stock')) return 'Se agotó un producto mientras comprabas. Revisá el carrito.'
  if (m.includes('too many reservations')) return 'Hay demasiadas compras sin pagar desde tu conexión. Probá de nuevo en unos minutos.'
  if (m.includes('product unavailable')) return 'Un producto ya no está disponible. Revisá el carrito.'
  if (m.includes('invalid coupon')) return 'Ese cupón no es válido.'
  if (m.includes('invalid cart')) return 'Revisá las cantidades del carrito (de 1 a 10 por producto).'
  if (m.includes('already reviewed')) return 'Ya dejaste tu reseña para este producto.'
  if (m.includes('auth required') || m.includes('JWT')) return 'Ingresá a tu cuenta para seguir.'
  return 'Algo salió mal. Probá de nuevo en un momento.'
}
