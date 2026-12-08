import { atom, read, update } from 'claude-code'
import type { Register, SessionRateLimit, SessionUsage } from 'claude-code'

import type { Limite, Usage } from '../types'

const usage = atom({ plugin: 'barre-usage', key: 'usage' } as const, null)

function limite(rl: SessionRateLimit[], kind: string): Limite | undefined {
  const w = rl.find(r => r.kind === kind)
  return w ? { pct: w.percentUsed, reset: w.resetsAt } : undefined
}

// Lit les chiffres ; la fenêtre est celle du compactage (400k) quand elle est connue.
async function mesurer($: { session: { usage: (a?: { breakdown?: 'summary' }) => Promise<SessionUsage> } }): Promise<Usage> {
  let u: SessionUsage
  try {
    u = await $.session.usage({ breakdown: 'summary' })
  } catch {
    u = await $.session.usage()
  }
  const b = u.context.breakdown
  const fenetre = b?.rawMaxTokens ?? u.context.window
  const tokens = u.context.tokens ?? b?.totalTokens
  return {
    contexte: tokens !== undefined && fenetre ? Math.round((tokens / fenetre) * 100) : u.context.percent,
    tokens,
    fenetre,
    coutUsd: u.cost?.usd,
    cinqH: limite(u.rateLimits, 'five_hour'),
    semaine: limite(u.rateLimits, 'seven_day'),
  }
}

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')}M` : `${Math.round(n / 1000)}k`)
const dollars = (n: number) => `≈ ${n.toFixed(2).replace('.', ',')} $`

function dans(iso: string | undefined, now: number): string {
  if (!iso) return ''
  const ms = Date.parse(iso) - now
  if (!(ms > 0)) return ''
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  if (h >= 24) return `${Math.floor(h / 24)}j ${h % 24}h`
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`
}

// ---------- Dessin SVG (desktop, VS Code, mobile) ----------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// Largeur approximative d'un texte en 11,5 px system-ui.
const larg = (s: string, gras = false) => Math.ceil(s.length * (gras ? 6.9 : 6.4))

type Morceau = { label: string; pct: number | undefined; jaugeW: number; grad: string; valeur: string; note: string; ton?: string }

function teinte(p: number | undefined, defaut: string): string {
  if (p === undefined) return defaut
  return p >= 90 ? 'rouge' : p >= 70 ? 'orange' : defaut
}

function svg(morceaux: Morceau[]): { source: string; width: number; height: number } {
  const H = 26
  const PAD = 12
  const GAP = 8
  let x = 0
  let corps = ''
  for (const m of morceaux) {
    const wl = larg(m.label)
    const wv = larg(m.valeur, true)
    const wn = m.note ? larg(m.note) : 0
    const w = PAD + wl + 10 + m.jaugeW + 10 + wv + (wn ? 8 + wn : 0) + PAD
    const p = Math.max(0, Math.min(100, m.pct ?? 0))
    const fill = p > 0 ? Math.max(6, (p / 100) * m.jaugeW) : 0
    let cx = x + PAD
    corps += `<rect class="pill" x="${x + 0.5}" y="0.5" width="${w - 1}" height="${H - 1}" rx="${(H - 1) / 2}"/>`
    corps += `<text class="lab" x="${cx}" y="17">${esc(m.label)}</text>`
    cx += wl + 10
    corps += `<rect class="track" x="${cx}" y="10" width="${m.jaugeW}" height="6" rx="3"/>`
    if (fill) corps += `<rect fill="url(#${m.grad})" x="${cx}" y="10" width="${fill.toFixed(1)}" height="6" rx="3"/>`
    cx += m.jaugeW + 10
    corps += `<text class="val${m.ton ? ' ' + m.ton : ''}" x="${cx}" y="17">${esc(m.valeur)}</text>`
    cx += wv + 8
    if (m.note) corps += `<text class="lab" x="${cx}" y="17">${esc(m.note)}</text>`
    x += w + GAP
  }
  const W = Math.max(1, x - GAP)
  const g = (id: string, a: string, b: string) =>
    `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>${g('jaune', '#f5a524', '#ffd84d')}${g('blanc', '#c9c9c9', '#ffffff')}${g('vert', '#22c55e', '#86efac')}${g('orange', '#f97316', '#fdba74')}${g('rouge', '#dc2626', '#f87171')}</defs>` +
    `<style>` +
    `text{font-family:-apple-system,BlinkMacSystemFont,system-ui,sans-serif;font-size:11.5px}` +
    `.pill{fill:rgba(0,0,0,.05);stroke:rgba(0,0,0,.10)}.track{fill:rgba(0,0,0,.12)}` +
    `.lab{fill:#6b6b6b}.val{fill:#1f1f1f;font-weight:600}.orange{fill:#ea580c}.rouge{fill:#dc2626}` +
    `@media (prefers-color-scheme:dark){.pill{fill:rgba(255,255,255,.06);stroke:rgba(255,255,255,.10)}.track{fill:rgba(255,255,255,.14)}.lab{fill:#a3a3a3}.val{fill:#f2f2f2}.orange{fill:#fb923c}.rouge{fill:#f87171}}` +
    `</style>${corps}</svg>`
  return { source, width: W, height: H }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      const u = await mesurer($)
      await update($, usage, () => u)
    } catch {}
    return r
  })

  on('session.measure', async ($, e, next) => {
    try {
      const u = await mesurer($)
      await update($, usage, () => u)
    } catch {}
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const u = await read($, usage)
    if (e.props.hasSurvey || u === null) return next(e)

    const now = await $.clock.now()
    const session = u.tokens !== undefined && u.fenetre ? `${k(u.tokens)} / ${k(u.fenetre)}` : '–'
    const cout = u.coutUsd !== undefined ? dollars(u.coutUsd) : ''
    const pc = (l?: Limite) => (l ? `${Math.round(l.pct)} %` : '–')

    if (e.surface !== 'terminal') {
      const { Svg } = $.ui.resolve(e)
      const d = svg([
        { label: 'Session', pct: u.contexte, jaugeW: 56, grad: teinte(u.contexte, 'jaune'), valeur: session, note: cout },
        { label: '5 h', pct: u.cinqH?.pct, jaugeW: 90, grad: teinte(u.cinqH?.pct, 'blanc'), valeur: pc(u.cinqH), note: dans(u.cinqH?.reset, now), ton: u.cinqH && u.cinqH.pct >= 70 ? teinte(u.cinqH.pct, '') : undefined },
        { label: 'Semaine', pct: u.semaine?.pct, jaugeW: 90, grad: teinte(u.semaine?.pct, 'vert'), valeur: pc(u.semaine), note: dans(u.semaine?.reset, now), ton: u.semaine && u.semaine.pct >= 70 ? teinte(u.semaine.pct, '') : undefined },
      ])
      const alt = `Session ${session} ${cout}, 5 h ${pc(u.cinqH)}, semaine ${pc(u.semaine)}`
      return <Svg source={d.source} alt={alt} width={d.width} height={d.height} />
    }

    // Terminal : une ligne de texte.
    const { Box, Text } = $.ui.resolve(e)
    const couleur = (p: number) => (p >= 90 ? 'error' : p >= 70 ? 'warning' : 'success')
    const barre = (p = 0) => {
      const n = Math.max(0, Math.min(8, Math.round(p / 12.5)))
      return '━'.repeat(n) + '─'.repeat(8 - n)
    }
    const morceau = (nom: string, l: Limite | undefined) => (
      <Text>
        <Text dimColor>{nom} </Text>
        <Text color={l ? couleur(l.pct) : undefined}>{barre(l?.pct)}</Text>
        <Text bold> {pc(l)}</Text>
        <Text dimColor> {l ? dans(l.reset, now) : ''}</Text>
      </Text>
    )
    return (
      <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
        <Text>
          <Text dimColor>Session </Text>
          <Text color="warning">{barre(u.contexte)}</Text>
          <Text bold> {session}</Text>
          <Text dimColor> {cout}</Text>
        </Text>
        {morceau('5 h', u.cinqH)}
        {morceau('Semaine', u.semaine)}
      </Box>
    )
  })
}
