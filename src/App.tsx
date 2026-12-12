import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import Admin from './Admin'
import type { Session } from '@supabase/supabase-js'
import {
  CATEGORIES, cartStore, friendly, go, imageUrl, isAdmin, money, quote, supabase,
  useCart, useRoute, useSession, type Product, type Quote,
} from './lib'

export default function App() {
  const session = useSession()
  const { path, params } = useRoute()
  const [cartOpen, setCartOpen] = useState(false)

  let page: ReactNode
  if (path === '/') page = <Catalog params={params} />
  else if (path.startsWith('/p/')) page = <Detail id={path.slice(3)} session={session} onAdded={() => setCartOpen(true)} />
  else if (path === '/ingresar') page = <Login session={session} />
  else if (path === '/checkout') page = <Checkout session={session} />
  else if (path === '/pedidos') page = <Orders session={session} highlight={params.get('id')} />
  else if (path === '/cuenta') page = <Account session={session} />
  else if (path === '/admin') page = isAdmin(session) ? <Admin /> : <NotFound />
  else page = <NotFound />

  return (
    <>
      <Header session={session} onCart={() => setCartOpen(true)} />
      <main className="wrap">{page}</main>
      {cartOpen && <CartPanel session={session} onClose={() => setCartOpen(false)} />}
      <footer className="wrap foot">
        <span>Ficha. Consolas y fichines revisados uno por uno.</span>
        <span className="muted">Pagos con Mercado Pago. Nunca vemos tu tarjeta.</span>
      </footer>
    </>
  )
}

function Header({ session, onCart }: { session: Session | null | undefined; onCart: () => void }) {
  const cart = useCart()
  const count = cart.reduce((n, l) => n + l.quantity, 0)
  return (
    <header className="top">
      <div className="wrap top-in">
        <a href="#/" className="logo" aria-label="Ficha, inicio"><span className="dot" />FICHA</a>
        <nav className="nav">
          {isAdmin(session) && <a href="#/admin">Admin</a>}
          {session ? (
            <>
              <a href="#/pedidos">Mis pedidos</a>
              <a href="#/cuenta">Mi cuenta</a>
            </>
          ) : session === null ? <a href="#/ingresar">Ingresar</a> : null}
          <button className="btn ghost" onClick={onCart} aria-label={`Carrito, ${count} productos`}>
            Carrito <span className="badge">{count}</span>
          </button>
        </nav>
      </div>
    </header>
  )
}

function ProductImage({ p, big }: { p: Pick<Product, 'image_path' | 'name' | 'category'>; big?: boolean }) {
  // Primero la foto del catálogo inicial (viaja con el sitio), después la del bucket, después el placeholder.
  const [step, setStep] = useState(0)
  const local = p.image_path ? `${import.meta.env.BASE_URL}img/${encodeURIComponent(p.image_path)}` : null
  const src = step === 0 ? local : step === 1 ? imageUrl(p.image_path) : null
  const broken = false
  const setBroken = () => setStep((s) => s + 1)
  if (!src || broken) {
    return (
      <div className={`ph ${big ? 'ph-big' : ''}`} aria-hidden="true">
        <span>{CATEGORIES[p.category] ?? ''}</span>
      </div>
    )
  }
  return <img className={`ph ${big ? 'ph-big' : ''}`} src={src} alt={p.name} loading="lazy" onError={() => setBroken()} />
}

function Catalog({ params }: { params: URLSearchParams }) {
  const q = params.get('q') ?? ''
  const cat = params.get('cat') ?? ''
  const [items, setItems] = useState<Product[] | null>(null)
  const [error, setError] = useState(false)
  const [text, setText] = useState(q)

  useEffect(() => {
    let alive = true
    setItems(null); setError(false)
    let req = supabase.from('products')
      .select('id,name,description,category,price_cents,stock,image_path,active')
      .eq('active', true).order('name').limit(60)
    const term = q.trim().slice(0, 60).replace(/[%_,()\\]/g, ' ')
    if (term) req = req.ilike('name', `%${term}%`)
    if (cat && CATEGORIES[cat]) req = req.eq('category', cat)
    req.then(({ data, error }) => {
      if (!alive) return
      if (error) setError(true)
      else setItems(data as Product[])
    })
    return () => { alive = false }
  }, [q, cat])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault(); document.getElementById('buscar')?.focus()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const link = (next: { q?: string; cat?: string }) => {
    const p = new URLSearchParams()
    const nq = next.q ?? q
    const nc = next.cat ?? cat
    if (nq) p.set('q', nq)
    if (nc) p.set('cat', nc)
    return `#/${p.toString() ? `?${p}` : ''}`
  }

  return (
    <section>
      <div className="hero">
        <h1>Consolas y fichines revisados uno por uno.</h1>
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go(link({ q: text }).slice(1)) }}>
          <input id="buscar" type="search" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Buscar en la tienda" aria-label="Buscar productos" maxLength={60} />
          <kbd>/</kbd>
        </form>
      </div>
      <div className="chips" role="list">
        <a role="listitem" className={`chip ${!cat ? 'on' : ''}`} href={link({ cat: '' })}>Todo</a>
        {Object.entries(CATEGORIES).map(([k, v]) => (
          <a role="listitem" key={k} className={`chip ${cat === k ? 'on' : ''}`} href={link({ cat: k })}>{v}</a>
        ))}
      </div>
      {error ? (
        <div className="empty">
          <p>No pudimos cargar el catálogo.</p>
          <button className="btn" onClick={() => location.reload()}>Reintentar</button>
        </div>
      ) : items === null ? (
        <div className="grid">{Array.from({ length: 9 }, (_, i) => <div key={i} className="card sk" />)}</div>
      ) : items.length === 0 ? (
        <div className="empty"><p>No encontramos nada con "{q}". Probá con "control" o "arcade".</p></div>
      ) : (
        <div className="grid">
          {items.map((p) => (
            <a key={p.id} href={`#/p/${p.id}`} className={`card ${p.stock === 0 ? 'out' : ''}`}>
              <ProductImage p={p} />
              <div className="card-b">
                <span className="name">{p.name}</span>
                <span className="price">{money(p.price_cents)}</span>
                <Stock n={p.stock} />
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  )
}

function Stock({ n }: { n: number }) {
  if (n === 0) return <span className="stock none">Sin stock</span>
  if (n <= 2) return <span className="stock few">Quedan {n}</span>
  return <span className="stock">{n} disponibles</span>
}

type Review = { id: string; author_name: string; body: string; created_at: string }

function Detail({ id, session, onAdded }: { id: string; session: Session | null | undefined; onAdded: () => void }) {
  const [p, setP] = useState<Product | null | undefined>(undefined)
  const [qty, setQty] = useState(1)
  const [reviews, setReviews] = useState<Review[]>([])
  const [body, setBody] = useState('')
  const [msg, setMsg] = useState('')
  const [sending, setSending] = useState(false)

  const loadReviews = () =>
    supabase.from('reviews').select('id,author_name,body,created_at').eq('product_id', id)
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setReviews((data as Review[]) ?? []))

  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) { setP(null); return }
    supabase.from('products').select('id,name,description,category,price_cents,stock,image_path,active')
      .eq('id', id).maybeSingle().then(({ data }) => setP((data as Product) ?? null))
    loadReviews()
  }, [id])

  if (p === undefined) return <div className="detail"><div className="ph ph-big sk" /><div /></div>
  if (p === null) return <NotFound />

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true); setMsg('')
    const { error } = await supabase.from('reviews').insert({ product_id: p.id, body: body.trim() })
    setSending(false)
    if (error) setMsg(friendly(error))
    else { setBody(''); setMsg('Gracias, tu reseña ya se ve.'); loadReviews() }
  }

  return (
    <section>
      <a href="#/" className="back">Volver al catálogo</a>
      <div className="detail">
        <ProductImage p={p} big />
        <div className="detail-b">
          <span className="eyebrow">{CATEGORIES[p.category]}</span>
          <h1>{p.name}</h1>
          <p className="big-price">{money(p.price_cents)}</p>
          <Stock n={p.stock} />
          <p className="desc">{p.description}</p>
          {p.stock > 0 && (
            <div className="buy">
              <div className="stepper" aria-label="Cantidad">
                <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Uno menos">−</button>
                <span aria-live="polite">{qty}</span>
                <button onClick={() => setQty(Math.min(10, p.stock, qty + 1))} aria-label="Uno más">+</button>
              </div>
              <button className="btn primary" onClick={() => { cartStore.add(p, qty); onAdded() }}>Agregar al carrito</button>
            </div>
          )}
        </div>
      </div>

      <div className="reviews">
        <h2>Reseñas</h2>
        {session ? (
          <form onSubmit={send} className="review-form">
            <label htmlFor="resena">Tu reseña</label>
            <textarea id="resena" value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} rows={3}
              placeholder="Cómo llegó, cómo anda, qué te pareció." />
            <div className="row">
              <span className="muted">{body.length}/500</span>
              <button className="btn" disabled={sending || !body.trim()}>Publicar</button>
            </div>
            {msg && <p className="note" role="status">{msg}</p>}
          </form>
        ) : <p className="muted"><a href="#/ingresar">Ingresá</a> para dejar tu reseña.</p>}
        {reviews.length === 0 ? <p className="muted">Todavía nadie la reseñó.</p> : (
          <ul className="review-list">
            {reviews.map((r) => (
              <li key={r.id}>
                <span className="author">{r.author_name}</span>
                <span className="muted">{new Date(r.created_at).toLocaleDateString('es-AR')}</span>
                <p>{r.body}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function useQuote(coupon?: string) {
  const cart = useCart()
  const [q, setQ] = useState<Quote | null>(null)
  const [err, setErr] = useState('')
  const key = useMemo(() => JSON.stringify(cart.map((l) => [l.product_id, l.quantity])) + (coupon ?? ''), [cart, coupon])
  useEffect(() => {
    if (cart.length === 0) { setQ(null); return }
    let alive = true
    setErr('')
    quote(cart, coupon).then((r) => alive && setQ(r)).catch((e) => alive && setErr(friendly(e)))
    return () => { alive = false }
  }, [key])
  return { cart, q, err }
}

function Lines({ q }: { q: Quote }) {
  return (
    <ul className="lines">
      {q.lines.map((l) => (
        <li key={l.product_id} className={l.available ? '' : 'off'}>
          <span>{l.name ?? 'Producto no disponible'} <span className="muted">x{l.quantity}</span></span>
          <span>{l.available ? money(l.line_cents) : 'Sin stock'}</span>
        </li>
      ))}
    </ul>
  )
}

function CartPanel({ session, onClose }: { session: Session | null | undefined; onClose: () => void }) {
  const { cart, q, err } = useQuote()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onClick={onClose}>
      <aside className="panel" role="dialog" aria-modal="true" aria-label="Carrito" onClick={(e) => e.stopPropagation()}>
        <div className="panel-h">
          <h2>Carrito</h2>
          <button className="btn ghost" onClick={onClose} aria-label="Cerrar carrito">Cerrar</button>
        </div>
        {cart.length === 0 ? <p className="muted">Tu carrito está vacío.</p> : (
          <>
            <ul className="cart-list">
              {cart.map((l) => {
                const line = q?.lines.find((x) => x.product_id === l.product_id)
                return (
                  <li key={l.product_id}>
                    <span className="name">{l.name}</span>
                    <div className="row">
                      <div className="stepper small">
                        <button onClick={() => cartStore.set(l.product_id, l.quantity - 1)} aria-label="Uno menos">−</button>
                        <span>{l.quantity}</span>
                        <button onClick={() => cartStore.set(l.product_id, l.quantity + 1)} aria-label="Uno más">+</button>
                      </div>
                      <span>{line ? (line.available ? money(line.line_cents) : 'Sin stock') : '...'}</span>
                    </div>
                    <button className="link" onClick={() => cartStore.set(l.product_id, 0)}>Quitar</button>
                  </li>
                )
              })}
            </ul>
            {err && <p className="error">{err}</p>}
            <div className="total">
              <span>Total</span>
              <strong>{q ? money(q.total_cents) : <span className="sk-inline" />}</strong>
            </div>
            <p className="muted small">El total lo calcula la tienda con los precios del momento.</p>
            <button className="btn primary wide" disabled={!q || q.total_cents === 0}
              onClick={() => { onClose(); go(session ? '/checkout' : '/ingresar?next=checkout') }}>
              Ir a pagar
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

function NeedLogin({ session, children }: { session: Session | null | undefined; children: ReactNode }) {
  if (session === undefined) return <div className="sk block" />
  if (session === null) {
    return <div className="empty"><p>Ingresá a tu cuenta para ver esto.</p><a className="btn primary" href="#/ingresar">Ingresar</a></div>
  }
  return <>{children}</>
}

type Profile = { full_name: string; address_line: string; city: string; postal_code: string }

function Checkout({ session }: { session: Session | null | undefined }) {
  const [coupon, setCoupon] = useState('')
  const [applied, setApplied] = useState('')
  const { cart, q, err } = useQuote(applied)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!session) return
    supabase.from('profiles').select('full_name,address_line,city,postal_code').maybeSingle()
      .then(({ data }) => setProfile(data as Profile))
  }, [session])

  const pay = async () => {
    setBusy(true); setError('')
    const items = cart.map(({ product_id, quantity }) => ({ product_id, quantity }))
    const { data, error } = await supabase.rpc('checkout', { items, coupon: applied || null })
    if (error) { setBusy(false); setError(friendly(error)); return }
    const order = data as { order_id: string }
    // La preferencia de Mercado Pago la arma la Edge Function con el total de la base.
    const res = await supabase.functions.invoke('pagar', { body: { order_id: order.order_id } })
    const init = (res.data as { init_point?: string } | null)?.init_point
    // El carrito se vacía recién cuando el pedido figura pagado (si vuelve atrás, lo sigue teniendo).
    setBusy(false)
    if (init && /^https:\/\/([a-z0-9-]+\.)*mercadopago\.com(\.ar)?\//.test(init)) location.assign(init)
    else go(`/pedidos?id=${order.order_id}`)
  }

  return (
    <NeedLogin session={session}>
      <section className="checkout">
        <h1>Finalizar compra</h1>
        {cart.length === 0 ? <div className="empty"><p>Tu carrito está vacío.</p><a className="btn" href="#/">Ver productos</a></div> : (
          <div className="two">
            <div className="stack">
              <div className="box">
                <h2>Envío</h2>
                {profile && profile.address_line ? (
                  <p>{profile.full_name && <><strong>{profile.full_name}</strong><br /></>}
                    {profile.address_line}, {profile.city} {profile.postal_code}</p>
                ) : <p className="error">Falta tu dirección.</p>}
                <a href="#/cuenta" className="link">Cambiar en Mi cuenta</a>
              </div>
              <form className="box" onSubmit={(e) => { e.preventDefault(); setApplied(coupon.trim().toUpperCase()) }}>
                <h2>Cupón</h2>
                <div className="row">
                  <input className="mono" value={coupon} onChange={(e) => setCoupon(e.target.value)} maxLength={20}
                    placeholder="PICA10" aria-label="Código de cupón" autoComplete="off" />
                  <button className="btn">Aplicar</button>
                </div>
                {q?.coupon.status === 'applied' && <p className="ok">{q.coupon.code} aplicado: -{money(q.discount_cents)}</p>}
                {q?.coupon.status === 'invalid' && <p className="error">Ese cupón no es válido.</p>}
              </form>
            </div>
            <div className="box summary">
              <h2>Resumen</h2>
              {q ? <Lines q={q} /> : <div className="sk block" />}
              {q && q.discount_cents > 0 && <div className="row"><span>Descuento</span><span className="ok">-{money(q.discount_cents)}</span></div>}
              <div className="total"><span>Total</span><strong>{q ? money(q.total_cents) : ''}</strong></div>
              {(error || err) && <p className="error" role="alert">{error || err}</p>}
              <button className="btn primary wide" onClick={pay} disabled={busy || !q || q.total_cents === 0 || !profile?.address_line}>
                {busy ? 'Preparando el pago...' : q ? `Pagar ${money(q.total_cents)} con Mercado Pago` : 'Pagar'}
              </button>
              <p className="muted small">Te llevamos a Mercado Pago. Nunca vemos tu tarjeta.</p>
            </div>
          </div>
        )}
      </section>
    </NeedLogin>
  )
}

type Order = {
  id: string; status: 'pending' | 'paid' | 'cancelled'; total_cents: number; discount_cents: number
  coupon_code: string | null; ship_to: string; created_at: string; expires_at: string
  order_items: { name: string; quantity: number; unit_price_cents: number }[]
}
const STATUS = { pending: 'Esperando pago', paid: 'Pagado', cancelled: 'Cancelado' }

function Orders({ session, highlight }: { session: Session | null | undefined; highlight: string | null }) {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const load = () => supabase.from('orders')
    .select('id,status,total_cents,discount_cents,coupon_code,ship_to,created_at,expires_at,order_items(name,quantity,unit_price_cents)')
    .order('created_at', { ascending: false }).limit(50)
    .then(({ data }) => setOrders((data as Order[]) ?? []))
  const [checking, setChecking] = useState('')
  const verify = async (id: string) => {
    setChecking(id)
    const { data } = await supabase.functions.invoke('confirmar', { body: { order_id: id } })
    if ((data as { status?: string } | null)?.status === 'paid') cartStore.clear()
    await load()
    setChecking('')
  }
  useEffect(() => {
    if (!session) return
    load()
    // Vuelta de Mercado Pago: la URL no decide nada, se le pregunta al servidor.
    if (highlight && /^[0-9a-f-]{36}$/i.test(highlight)) verify(highlight)
  }, [session])
  return (
    <NeedLogin session={session}>
      <section>
        <h1>Mis pedidos</h1>
        {orders === null ? <div className="sk block" /> : orders.length === 0 ? (
          <div className="empty"><p>Todavía no compraste nada.</p><a className="btn" href="#/">Ver productos</a></div>
        ) : (
          <ul className="orders">
            {orders.map((o) => (
              <li key={o.id} className={`box ${o.id === highlight ? 'hl' : ''}`}>
                <div className="row">
                  <span className="mono">#{o.id.slice(0, 8)}</span>
                  <span className={`pill ${o.status}`}>{STATUS[o.status]}</span>
                </div>
                <ul className="lines">
                  {o.order_items.map((i, k) => (
                    <li key={k}><span>{i.name} <span className="muted">x{i.quantity}</span></span><span>{money(i.unit_price_cents * i.quantity)}</span></li>
                  ))}
                </ul>
                {o.coupon_code && <div className="row"><span className="mono">{o.coupon_code}</span><span className="ok">-{money(o.discount_cents)}</span></div>}
                <div className="row"><span className="muted">{new Date(o.created_at).toLocaleString('es-AR')}</span><strong>{money(o.total_cents)}</strong></div>
                <p className="muted small">Envío a {o.ship_to}</p>
                {o.status === 'pending' && (
                  <button className="btn" onClick={() => verify(o.id)} disabled={checking === o.id}>
                    {checking === o.id ? 'Consultando a Mercado Pago...' : 'Verificar pago'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </NeedLogin>
  )
}

function Account({ session }: { session: Session | null | undefined }) {
  const [p, setP] = useState<Profile | null>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!session) return
    supabase.from('profiles').select('full_name,address_line,city,postal_code').maybeSingle()
      .then(({ data }) => setP((data as Profile) ?? { full_name: '', address_line: '', city: '', postal_code: '' }))
  }, [session])
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!session || !p) return
    const { error } = await supabase.from('profiles').update({
      full_name: p.full_name.trim(), address_line: p.address_line.trim(), city: p.city.trim(), postal_code: p.postal_code.trim(),
    }).eq('id', session.user.id)
    setMsg(error ? 'No pudimos guardar. Revisá los datos.' : 'Dirección guardada')
  }
  const field = (k: keyof Profile, label: string, max: number, auto: string) => (
    <label className="field">
      <span>{label}</span>
      <input value={p?.[k] ?? ''} maxLength={max} autoComplete={auto}
        onChange={(e) => p && setP({ ...p, [k]: e.target.value })} />
    </label>
  )
  return (
    <NeedLogin session={session}>
      <section className="narrow">
        <h1>Mi cuenta</h1>
        <p className="muted">{session?.user.email}</p>
        {p === null ? <div className="sk block" /> : (
          <form className="box stack" onSubmit={save}>
            <h2>Datos y dirección de envío</h2>
            {field('full_name', 'Nombre y apellido', 80, 'name')}
            {field('address_line', 'Calle y número', 160, 'street-address')}
            <div className="two-in">
              {field('city', 'Ciudad', 80, 'address-level2')}
              {field('postal_code', 'Código postal', 10, 'postal-code')}
            </div>
            <button className="btn primary">Guardar</button>
            {msg && <p className="note" role="status">{msg}</p>}
          </form>
        )}
        <div className="box stack">
          <h2>Seguridad</h2>
          <button className="btn" onClick={async () => { await supabase.auth.signOut({ scope: 'global' }); go('/') }}>
            Cerrar sesión en todos lados
          </button>
        </div>
      </section>
    </NeedLogin>
  )
}

function Login({ session }: { session: Session | null | undefined }) {
  const [tab, setTab] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const next = new URLSearchParams(location.hash.split('?')[1] ?? '').get('next') === 'checkout' ? '/checkout' : '/'

  useEffect(() => { if (session) go(next) }, [session])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    const r = tab === 'in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: name.trim().slice(0, 80) } } })
    setBusy(false)
    if (r.error) {
      setError(tab === 'in' ? 'El mail o la contraseña no coinciden.'
        : r.error.message.toLowerCase().includes('password') ? 'La contraseña necesita 10 caracteres o más, con mayúscula, minúscula, número y símbolo.'
        : 'No pudimos crear la cuenta con esos datos.')
    } else if (tab === 'up' && !r.data.session) {
      setError('Revisá tu mail para confirmar la cuenta.')
    }
  }

  return (
    <section className="narrow">
      <div className="box auth">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'in'} className={tab === 'in' ? 'on' : ''} onClick={() => { setTab('in'); setError('') }}>Ingresar</button>
          <button role="tab" aria-selected={tab === 'up'} className={tab === 'up' ? 'on' : ''} onClick={() => { setTab('up'); setError('') }}>Crear cuenta</button>
        </div>
        <form onSubmit={submit} className="stack">
          {tab === 'up' && (
            <label className="field"><span>Nombre</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
            </label>
          )}
          <label className="field"><span>Mail</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label className="field"><span>Contraseña</span>
            <div className="row">
              <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={tab === 'in' ? 'current-password' : 'new-password'} minLength={10} maxLength={72} required />
              <button type="button" className="btn ghost" onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Mostrar'}</button>
            </div>
            {tab === 'up' && <small className="muted">10 caracteres o más, con mayúscula, minúscula, número y símbolo</small>}
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy}>{busy ? 'Un momento...' : tab === 'in' ? 'Ingresar' : 'Crear cuenta'}</button>
        </form>
      </div>
    </section>
  )
}

function NotFound() {
  return <div className="empty"><p>Esta página no existe.</p><a className="btn" href="#/">Ir al catálogo</a></div>
}
