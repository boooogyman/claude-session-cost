export type Totals = {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  requests: number
  agentTotal: number
}

declare module 'claude-code' {
  interface PluginState {
    'session-tokens': { totals: Shaped<Totals> }
  }
}
