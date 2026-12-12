# diVSecOps: front

Front de la app de la Picanthon Cyberseguridad (sábado 2026-12-12). Vacío a propósito: la regla 1 del evento es que se construye durante el evento, así que el código arranca a las 11.

Stack propuesto (se confirma a las 10:30): Vite + React + TypeScript, deploy en Vercel. Criterio y recetas en el repo del cerebro, `LucioFex/divSecOps` (`wiki/tienda/`).

## Lo que ya está prendido
- `.github/workflows/seguridad.yml`: gitleaks (secretos en todo el historial), Semgrep (React, TypeScript, secretos) y `npm audit` + `npm audit signatures` cuando exista el lockfile. Corre en cada push.
- Dependabot para npm y para las Actions, con 7 días de espera antes de proponer una versión nueva.
- Las Actions están fijadas por SHA, no por tag (defensa de supply chain: un tag se puede mover, un SHA no).
- `.npmrc` con `save-exact=true` (cada dependencia en una versión exacta) y `min-release-age=7`: npm no instala versiones publicadas hace menos de 7 días, que es la ventana típica de un paquete comprometido. Necesita npm 11.10 o más nuevo: `npm i -g npm@latest` antes de arrancar.
- `.gitignore` con `.env*` desde el primer commit.

## Reglas del repo
- El navegador nunca manda un precio ni un total. Solo `product_id` y `quantity`.
- En el front va solo la anon key de Supabase. La `service_role` nunca.
- Sin `dangerouslySetInnerHTML`.
- Cada paquete que sugiera la IA se verifica antes de instalar (`npm view <pkg> repository.url time.created`).
- Una rama por persona o sesión, merge a `main` cada 45 minutos, una sola persona hace el deploy.
