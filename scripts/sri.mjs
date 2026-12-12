// SRI: agrega integrity sha384 a cada <script src> y <link rel="stylesheet"> de dist/index.html,
// calculado sobre los archivos ya escritos en disco. Con --verificar no escribe nada y falla si falta
// un integrity o si alguno no coincide con el archivo (lo corre la CI después del build).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = 'dist'
const verificar = process.argv.includes('--verificar')
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const errores = []

// La URL lleva el base de Vite adelante (/divsecops-front/assets/...): se busca el sufijo que exista en dist.
const archivoDe = (url) => {
  const partes = url.split('?')[0].split('/').filter(Boolean)
  for (let i = 0; i < partes.length; i++) {
    const ruta = join(dist, ...partes.slice(i))
    if (existsSync(ruta)) return ruta
  }
  throw new Error(`No está en dist: ${url}`)
}

const hashDe = (url) => {
  const rel = archivoDe(url)
  return 'sha384-' + createHash('sha384').update(readFileSync(rel)).digest('base64')
}

const etiqueta = /<(script|link)\b[^>]*>/g
const salida = html.replace(etiqueta, (tag) => {
  const esScript = tag.startsWith('<script')
  const url = (tag.match(esScript ? /\ssrc="([^"]+)"/ : /\shref="([^"]+)"/) ?? [])[1]
  const esRecurso = esScript ? Boolean(url) : /rel="(stylesheet|modulepreload)"/.test(tag)
  if (!esRecurso || !url || /^(data:|https?:)/.test(url)) return tag
  const esperado = hashDe(url)
  const actual = (tag.match(/\sintegrity="([^"]+)"/) ?? [])[1]
  if (verificar) {
    if (actual !== esperado) errores.push(`${url}: integrity ${actual ? 'no coincide' : 'falta'}`)
    return tag
  }
  let nuevo = tag.replace(/\sintegrity="[^"]*"/, '')
  if (!/\scrossorigin/.test(nuevo)) nuevo = nuevo.replace(/^<(script|link)/, '<$1 crossorigin')
  return nuevo.replace(/^<(script|link)/, `<$1 integrity="${esperado}"`)
})

if (verificar) {
  if (errores.length) { console.error('SRI con errores:\n' + errores.join('\n')); process.exit(1) }
  console.log('SRI ok')
} else {
  writeFileSync(join(dist, 'index.html'), salida)
  console.log('SRI agregado')
}
