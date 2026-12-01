export type Totals = {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  requests: number
  agentTotal: number
}

/** Знімок на момент надсилання повідомлення. */
export type Mark = { at: number; usd: number; tokens: number }

/** Один хід: від одного повідомлення до наступного. */
export type Turn = { at: number; usd: number; tokens: number }

declare module 'claude-code' {
  interface PluginState {
    'session-tokens': {
      totals: Shaped<Totals>
      mark: Shaped<Mark | null>
      history: Shaped<Turn[]>
    }
  }
}
