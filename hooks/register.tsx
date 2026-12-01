import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Totals } from '../types'

const ZERO: Totals = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  requests: 0,
  agentTotal: 0,
}

// Тег форми: змінити, коли змінюються поля Totals.
const totals = atom({ plugin: 'session-tokens', key: 'totals' } as const, ZERO, {
  shape: 'totals-1',
})

const sum = (t: Totals) => t.input + t.output + t.cacheRead + t.cacheWrite

export const fmt = (n: number): string => {
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`
  return `${(n / 1_000_000).toFixed(n < 10_000_000 ? 2 : 1)}M`
}

// Суфікс, який мод дописує до назви сесії: « · ≈$1.23» (і старий « · 62k»).
const SUFFIX = / · (?:≈\$\d+(?:\.\d+)?|\d+(?:\.\d+)?[kM]?)$/

export const usd = (n: number): string =>
  n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : n.toFixed(0)

export const titled = (title: string, cost: number): string =>
  `${title.replace(SUFFIX, '')} · ≈$${usd(cost)}`

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'tokens',
      description: 'Токени сесії детально; /tokens reset — обнулити',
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

  // Назва сесії оновлюється на кожне надіслане повідомлення.
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const res = await next(e)
    // Поки назви немає, її генерує застосунок — не заважати.
    if (!e.session_title) return res
    // Оцінка /cost за всю сесію (не лише з моменту завантаження мода).
    const { cost } = await $.session.usage()
    if (!cost || cost.usd <= 0) return res

    return { ...res, sessionTitle: titled(e.session_title, cost.usd) }
  })

  on('command.run', { command: 'tokens' }, async ($, e) => {
    if (e.args.trim() === 'reset') {
      await update($, totals, () => ZERO)
      return { text: 'Лічильник обнулено.', isTextDisplayOnly: true }
    }

    const t = await read($, totals)
    const usage = await $.session.usage()
    const lines = [
      `Усього: ${fmt(sum(t))} (${t.requests} запитів)`,
      `Вхід: ${fmt(t.input)}`,
      `Вихід: ${fmt(t.output)}`,
      `Кеш, читання: ${fmt(t.cacheRead)}`,
      `Кеш, запис: ${fmt(t.cacheWrite)}`,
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

    return { text: lines.join('\n'), isTextDisplayOnly: true }
  })
}
