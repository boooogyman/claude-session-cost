import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Mark, Totals, Turn } from '../types'

const ZERO: Totals = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  requests: 0,
  agentTotal: 0,
}

// Теги форми: змінити, коли змінюються поля типу.
const totals = atom({ plugin: 'session-tokens', key: 'totals' } as const, ZERO, {
  shape: 'totals-1',
})
const mark = atom({ plugin: 'session-tokens', key: 'mark' } as const, null, {
  shape: 'mark-1',
})
const history = atom({ plugin: 'session-tokens', key: 'history' } as const, [], {
  shape: 'history-1',
})

const KEEP = 50
const SHOW = 10

const sum = (t: Totals) => t.input + t.output + t.cacheRead + t.cacheWrite

export const fmt = (n: number): string => {
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`
  return `${(n / 1_000_000).toFixed(n < 10_000_000 ? 2 : 1)}M`
}

export const usd = (n: number): string =>
  n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : n.toFixed(0)

// Суфікс мода в назві: « · ≈$1.23 · +$0.08», « · ≈$1.23», старий « · 62k».
const NUM = String.raw`\d+(?:\.\d+)?`
const SUFFIX = new RegExp(
  String.raw` · (?:≈\$${NUM}(?: · \+\$${NUM})?|${NUM}[kM]?)$`,
)

export const titled = (title: string, total: number, last?: number): string =>
  `${title.replace(SUFFIX, '')} · ≈$${usd(total)}` +
  (last === undefined ? '' : ` · +$${usd(last)}`)

const BARS = '▁▂▃▄▅▆▇█'

export const spark = (xs: readonly number[]): string => {
  const max = Math.max(...xs, 0)
  if (max <= 0) return '▁'.repeat(xs.length)
  return xs
    .map(x => BARS[Math.min(BARS.length - 1, Math.floor((x / max) * BARS.length))] ?? '▁')
    .join('')
}

const hhmm = (ms: number): string => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'tokens',
      description: 'Токени і вартість сесії по ходах; /tokens reset — обнулити',
    })

    return next(e)
  })

  // Кожна відповідь моделі: головний цикл і сабагенти.
  on('turn.step', async function* ($, e, next) {
    const res = yield* next(e)
    const u = res.usage
    if (u) {
      const all =
        u.input_tokens +
        u.output_tokens +
        u.cache_read_input_tokens +
        u.cache_creation_input_tokens
      await update($, totals, t => ({
        input: t.input + u.input_tokens,
        output: t.output + u.output_tokens,
        cacheRead: t.cacheRead + u.cache_read_input_tokens,
        cacheWrite: t.cacheWrite + u.cache_creation_input_tokens,
        requests: t.requests + 1,
        agentTotal: t.agentTotal + (e.agentId ? all : 0),
      }))
    }

    return res
  })

  // На кожне надіслане повідомлення: закрити попередній хід і оновити назву.
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const res = await next(e)
    const { cost } = await $.session.usage()
    if (!cost) return res
    const now: Mark = {
      at: await $.clock.now(),
      usd: cost.usd,
      tokens: sum(await read($, totals)),
    }
    const prev = await read($, mark)
    await update($, mark, () => now)

    let last: number | undefined
    if (prev) {
      const turn: Turn = {
        at: prev.at,
        usd: Math.max(0, now.usd - prev.usd),
        tokens: Math.max(0, now.tokens - prev.tokens),
      }
      last = turn.usd
      await update($, history, h => [...h, turn].slice(-KEEP))
    }

    // Поки назви немає, її генерує застосунок — не заважати.
    if (!e.session_title || cost.usd <= 0) return res

    return { ...res, sessionTitle: titled(e.session_title, cost.usd, last) }
  })

  on('command.run', { command: 'tokens' }, async ($, e) => {
    if (e.args.trim() === 'reset') {
      await update($, totals, () => ZERO)
      await update($, history, () => [])
      await update($, mark, () => null)
      return { text: 'Лічильник і історію обнулено.', isTextDisplayOnly: true }
    }

    const t = await read($, totals)
    const h = await read($, history)
    const usage = await $.session.usage()
    const lines = [
      `Усього: ${fmt(sum(t))} (${t.requests} запитів)`,
      `Вхід ${fmt(t.input)} · вихід ${fmt(t.output)} · кеш ${fmt(t.cacheRead)} читання / ${fmt(t.cacheWrite)} запис`,
      `З них сабагенти: ${fmt(t.agentTotal)}`,
    ]
    if (usage.context.tokens !== undefined) {
      lines.push(
        `Контекст: ${fmt(usage.context.tokens)} / ${fmt(usage.context.window)} (${usage.context.percent ?? 0}%)`,
      )
    }
    if (usage.cost) {
      lines.push(`Вартість (оцінка): $${usage.cost.usd.toFixed(2)}`)
    }
    if (h.length > 0) {
      const avg = h.reduce((s, x) => s + x.usd, 0) / h.length
      lines.push(
        '',
        `Ходи (${h.length}): ${spark(h.map(x => x.usd))}  середній $${usd(avg)}`,
        ...h
          .slice(-SHOW)
          .reverse()
          .map(x => `${hhmm(x.at)}  $${usd(x.usd).padStart(5)}  ${fmt(x.tokens).padStart(6)}`),
      )
    }

    return { text: lines.join('\n'), isTextDisplayOnly: true }
  })
}
