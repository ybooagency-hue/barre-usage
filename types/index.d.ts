export type Limite = { pct: number; reset?: string }
export type Usage = {
  contexte?: number
  tokens?: number
  fenetre?: number
  coutUsd?: number
  cinqH?: Limite
  semaine?: Limite
}

declare module 'claude-code' {
  interface PluginState {
    'barre-usage': { usage: Usage | null }
  }
}
