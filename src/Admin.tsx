import { useEffect, useState, type FormEvent } from 'react'
import { CATEGORIES, imageUrl, money, supabase, type Product } from './lib'

type AdminOrder = {
  id: string; user_id: string; status: 'pending' | 'paid' | 'cancelled'; total_cents: number
  coupon_code: string | null; ship_to: string; created_at: string
  order_items: { name: string; quantity: number }[]
}
const STATUS = { pending: 'Esperando pago', paid: 'Pagado', cancelled: 'Cancelado' }
const EMPTY = { name: '', description: '', category: 'consolas', price: '', stock: '0', active: true, image_path: null as string | null }
const TYPES = ['image/png', 'image/jpeg', 'image/webp']

export default function Admin() {
  const [tab, setTab] = useState<'products' | 'orders'>('products')
  return (
    <section>
      <div className="row admin-h">
        <h1>Admin</h1>
        <div className="tabs admin-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'products'} className={tab === 'products' ? 'on' : ''} onClick={() => setTab('products')}>Productos</button>
          <button role="tab" aria-selected={tab === 'orders'} className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>Pedidos</button>
        </div>
      </div>
      {tab === 'products' ? <Products /> : <Orders />}
    </section>
  )
}

function Products() {
  const [items, setItems] = useState<Product[] | null>(null)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const load = () => supabase.from('products').select('id,name,description,category,price_cents,stock,image_path,active')
    .order('name').limit(100).then(({ data }) => setItems((data as Product[]) ?? []))
  useEffect(() => { load() }, [])
  return (
    <div className="two admin-two">
      <div className="box">
        <div className="row"><h2>Productos</h2><button className="btn primary" onClick={() => setEditing('new')}>Nuevo producto</button></div>
        {items === null ? <div className="sk block" /> : (
          <table className="table">
            <thead><tr><th>Producto</th><th>Precio</th><th>Stock</th><th>Estado</th></tr></thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className={editing === p.id ? 'sel' : ''} onClick={() => setEditing(p.id)} tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setEditing(p.id)}>
                  <td>{p.name}</td><td>{money(p.price_cents)}</td><td>{p.stock}</td>
                  <td>{p.active ? 'Visible' : <span className="muted">Archivado</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {editing && (
        <Editor key={editing} product={editing === 'new' ? null : items?.find((p) => p.id === editing) ?? null}
          onDone={() => { setEditing(null); load() }} />
      )}
    </div>
  )
}

function Editor({ product, onDone }: { product: Product | null; onDone: () => void }) {
  const [f, setF] = useState(product ? {
    name: product.name, description: product.description, category: product.category,
    price: String(product.price_cents / 100), stock: String(product.stock), active: product.active, image_path: product.image_path,
  } : EMPTY)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const upload = async (file: File) => {
    if (!TYPES.includes(file.type)) { setMsg('PNG, JPG o WebP, hasta 2 MB.'); return }
    if (file.size > 2 * 1024 * 1024) { setMsg('PNG, JPG o WebP, hasta 2 MB.'); return }
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const name = `${crypto.randomUUID()}.${ext}`
    setBusy(true)
    const { error } = await supabase.storage.from('product-images').upload(name, file, { contentType: file.type, upsert: false })
    setBusy(false)
    if (error) setMsg('No pudimos subir la imagen.')
    else { setF({ ...f, image_path: name }); setMsg('Imagen lista. Guardá para aplicarla.') }
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const price = Math.round(Number(f.price.replace(',', '.')) * 100)
    const stock = Number(f.stock)
    if (!f.name.trim() || !Number.isFinite(price) || price < 1 || !Number.isInteger(stock) || stock < 0) {
      setMsg('Revisá nombre, precio (mayor a 0) y stock (entero, 0 o más).'); return
    }
    const row = { name: f.name.trim(), description: f.description.trim(), category: f.category, price_cents: price, stock, active: f.active, image_path: f.image_path }
    setBusy(true)
    const { error } = product
      ? await supabase.from('products').update(row).eq('id', product.id)
      : await supabase.from('products').insert(row)
    setBusy(false)
    if (error) setMsg('No pudimos guardar. Revisá los datos.')
    else onDone()
  }

  const img = f.image_path ? imageUrl(f.image_path) : null
  return (
    <form className="box stack editor" onSubmit={save}>
      <div className="row"><h2>{product ? 'Editar producto' : 'Nuevo producto'}</h2>
        <button type="button" className="btn ghost" onClick={onDone}>Cerrar</button></div>
      <label className="field"><span>Nombre</span><input value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
      <label className="field"><span>Descripción</span><textarea value={f.description} maxLength={2000} rows={3} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <div className="two-in">
        <label className="field"><span>Precio en pesos</span><input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required /></label>
        <label className="field"><span>Stock</span><input inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} required /></label>
      </div>
      <label className="field"><span>Categoría</span>
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field drop"><span>Imagen</span>
        {img && <img src={img} alt="" className="thumb" />}
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <small className="muted">PNG, JPG o WebP, hasta 2 MB.</small>
      </label>
      <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
        <span>Visible en la tienda {!f.active && <small className="muted">Deja de verse en la tienda. Los pedidos viejos no cambian.</small>}</span></label>
      {msg && <p className="note" role="status">{msg}</p>}
      <button className="btn primary wide" disabled={busy}>{busy ? 'Guardando...' : 'Guardar'}</button>
    </form>
  )
}

function Orders() {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null)
  useEffect(() => {
    supabase.from('orders').select('id,user_id,status,total_cents,coupon_code,ship_to,created_at,order_items(name,quantity)')
      .order('created_at', { ascending: false }).limit(100).then(({ data }) => setOrders((data as AdminOrder[]) ?? []))
  }, [])
  return (
    <div className="box">
      <h2>Todos los pedidos</h2>
      {orders === null ? <div className="sk block" /> : orders.length === 0 ? <p className="muted">Todavía no hay pedidos.</p> : (
        <table className="table">
          <thead><tr><th>Pedido</th><th>Fecha</th><th>Ítems</th><th>Envío</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="mono">#{o.id.slice(0, 8)}</td>
                <td>{new Date(o.created_at).toLocaleString('es-AR')}</td>
                <td>{o.order_items.map((i) => `${i.name} x${i.quantity}`).join(', ')}</td>
                <td>{o.ship_to}</td>
                <td>{money(o.total_cents)}{o.coupon_code && <small className="muted"> {o.coupon_code}</small>}</td>
                <td><span className={`pill ${o.status}`}>{STATUS[o.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
