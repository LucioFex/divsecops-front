import { useEffect, useState, type FormEvent } from 'react'
import { CATEGORIES, imageUrl, money, supabase, type Product } from './lib'

// Panel de admin. El front solo muestra: quién es admin y qué puede escribir lo decide la base
// con private.is_admin() (app_metadata.role) en las políticas de products, orders y storage.

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const MAX_BYTES = 2 * 1024 * 1024

type Order = {
  id: string
  status: 'pending' | 'paid' | 'cancelled'
  total_cents: number
  coupon_code: string | null
  ship_to: string
  created_at: string
  order_items: { name: string; quantity: number; unit_price_cents: number }[]
}

export default function AdminHome() {
  const [tab, setTab] = useState<'productos' | 'pedidos'>('productos')
  return (
    <section>
      <h1>Admin</h1>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'productos'} className={tab === 'productos' ? 'on' : ''} onClick={() => setTab('productos')}>Productos</button>
        <button role="tab" aria-selected={tab === 'pedidos'} className={tab === 'pedidos' ? 'on' : ''} onClick={() => setTab('pedidos')}>Pedidos</button>
      </div>
      {tab === 'productos' ? <AdminProducts /> : <AdminOrders />}
    </section>
  )
}

function AdminProducts() {
  const [items, setItems] = useState<Product[] | null>(null)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [msg, setMsg] = useState('')

  async function load() {
    const { data, error } = await supabase
      .from('products')
      .select('id,name,description,category,price_cents,stock,image_path,active')
      .order('name')
      .limit(100)
    if (error) { setMsg('No pudimos cargar los productos.'); setItems([]); return }
    setItems(data as Product[])
  }
  useEffect(() => { load() }, [])

  async function toggle(p: Product) {
    const { error } = await supabase.from('products').update({ active: !p.active }).eq('id', p.id)
    setMsg(error ? 'No se pudo guardar el cambio.' : p.active ? 'Producto archivado.' : 'Producto activo otra vez.')
    load()
  }

  if (editing) {
    return <ProductForm initial={editing === 'new' ? null : editing}
      onDone={(m) => { setEditing(null); setMsg(m); load() }} onCancel={() => setEditing(null)} />
  }

  return (
    <div className="stack">
      <div className="row">
        <button className="btn primary" onClick={() => setEditing('new')}>Nuevo producto</button>
      </div>
      {msg && <p className="note" role="status">{msg}</p>}
      {items === null ? <div className="sk block" /> : (
        <table className="admin-table">
          <thead><tr><th>Producto</th><th>Precio</th><th>Stock</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>{p.name}<br /><span className="muted small">{CATEGORIES[p.category] ?? p.category}</span></td>
                <td>{money(p.price_cents)}</td>
                <td>{p.stock}</td>
                <td>{p.active ? 'Activo' : 'Archivado'}</td>
                <td className="row">
                  <button className="btn ghost" onClick={() => setEditing(p)}>Editar</button>
                  <button className="btn ghost" onClick={() => toggle(p)}>{p.active ? 'Archivar' : 'Activar'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function ProductForm({ initial, onDone, onCancel }: {
  initial: Product | null
  onDone: (msg: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState(initial?.category ?? 'consolas')
  const [price, setPrice] = useState(initial ? String(Math.round(initial.price_cents / 100)) : '')
  const [stock, setStock] = useState(initial ? String(initial.stock) : '0')
  const [active, setActive] = useState(initial?.active ?? true)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const pesos = Number(price)
    const units = Number(stock)
    if (!name.trim() || name.length > 120) return setError('El nombre va de 1 a 120 caracteres.')
    if (description.length > 2000) return setError('La descripción tiene hasta 2000 caracteres.')
    if (!Number.isInteger(pesos) || pesos < 1 || pesos > 999999) return setError('El precio es un número entero de pesos, mayor a 0.')
    if (!Number.isInteger(units) || units < 0 || units > 100000) return setError('El stock es un entero de 0 en adelante.')
    if (file && !TYPES[file.type]) return setError('La imagen tiene que ser PNG, JPG o WebP.')
    if (file && file.size > MAX_BYTES) return setError('La imagen pesa más de 2 MB.')

    setBusy(true)
    try {
      let image_path = initial?.image_path ?? null
      if (file) {
        // Nombre generado acá, nunca el del archivo: coincide con el check de image_path.
        const path = `${crypto.randomUUID()}.${TYPES[file.type]}`
        const up = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false })
        if (up.error) throw up.error
        image_path = path
      }
      const row = { name: name.trim(), description, category, price_cents: pesos * 100, stock: units, active, image_path }
      const { error } = initial
        ? await supabase.from('products').update(row).eq('id', initial.id)
        : await supabase.from('products').insert(row)
      if (error) throw error
      onDone(initial ? 'Producto actualizado.' : 'Producto creado.')
    } catch {
      setError('No se pudo guardar. Revisá los datos y probá de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const preview = file ? null : imageUrl(initial?.image_path ?? null)
  return (
    <form className="stack narrow admin-form" onSubmit={submit}>
      <h2>{initial ? 'Editar producto' : 'Nuevo producto'}</h2>
      <label>Nombre<input value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} /></label>
      <label>Descripción<textarea value={description} maxLength={2000} rows={4} onChange={(e) => setDescription(e.target.value)} /></label>
      <label>Categoría
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Precio en pesos<input inputMode="numeric" value={price} required onChange={(e) => setPrice(e.target.value)} /></label>
      <label>Stock<input inputMode="numeric" value={stock} required onChange={(e) => setStock(e.target.value)} /></label>
      <label className="row"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Activo en el catálogo</label>
      <label>Imagen (PNG, JPG o WebP, hasta 2 MB)
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {preview && <img src={preview} alt={`Imagen actual de ${name}`} style={{ maxWidth: 160 }} />}
      {error && <p className="note" role="alert">{error}</p>}
      <div className="row">
        <button className="btn primary" disabled={busy}>{busy ? 'Guardando...' : 'Guardar'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}

const STATUS: Record<Order['status'], string> = { pending: 'Pendiente', paid: 'Pagado', cancelled: 'Cancelado' }

function AdminOrders() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase
      .from('orders')
      .select('id,status,total_cents,coupon_code,ship_to,created_at,order_items(name,quantity,unit_price_cents)')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (error) setMsg('No pudimos cargar los pedidos.')
        setOrders((data as Order[] | null) ?? [])
      })
  }, [])

  if (orders === null) return <div className="sk block" />
  return (
    <div className="stack">
      {msg && <p className="note" role="status">{msg}</p>}
      {orders.length === 0 ? <p className="muted">Todavía no hay pedidos.</p> : (
        <table className="admin-table">
          <thead><tr><th>Fecha</th><th>Pedido</th><th>Productos</th><th>Envío</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{new Date(o.created_at).toLocaleString('es-AR')}</td>
                <td className="small">{o.id.slice(0, 8)}</td>
                <td>{o.order_items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}</td>
                <td className="small">{o.ship_to}</td>
                <td>{money(o.total_cents)}{o.coupon_code ? ` (${o.coupon_code})` : ''}</td>
                <td>{STATUS[o.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
