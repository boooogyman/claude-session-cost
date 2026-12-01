import { expect, test } from 'claude-code/testing'

const usage = (i: number, o: number, cr: number, cw: number) => ({
  input_tokens: i,
  output_tokens: o,
  cache_read_input_tokens: cr,
  cache_creation_input_tokens: cw,
  model: 'claude-opus-5-5',
})

const BASE = {
  hook_event_name: 'UserPromptSubmit',
  session_id: 's',
  transcript_path: '/t.jsonl',
  cwd: '/',
  prompt: 'привіт',
} as const

const TOKENS = {
  command: 'tokens',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
} as const

test('назва: сума і вартість останнього ходу; /tokens: історія', async ($, on) => {
  let n = 0
  const sizes = [usage(100, 2000, 50_000, 1000), usage(10, 500, 8000, 0)]
  on('turn.step', async function* (_, e) {
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: 'end_turn',
      usage: sizes[n++] ?? null,
    }
  })
  let usd = 0.5
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200_000 },
      rateLimits: [],
      cost: { usd },
    },
  }))
  on('classic.UserPromptSubmit', () => ({}))
  on('clock.now', () => ({ value: Date.UTC(2026, 11, 1, 10, 0) }))

  // Перше повідомлення: попереднього ходу ще нема — лише сума.
  const r1 = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія · 62k' })
  expect(r1.sessionTitle).toBe('Моя сесія · ≈$0.50')

  const step = { turnId: 't', index: 0, model: 'opus', messageCount: 1 }
  for await (const _ of $.turn.step(step)) void _
  for await (const _ of $.turn.step({ ...step, agentId: 'a1' })) void _
  usd = 1.234

  // Друге: хід коштував 0.734.
  const r2 = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія · ≈$0.50' })
  expect(r2.sessionTitle).toBe('Моя сесія · ≈$1.23 · +$0.73')

  // Третє: хід нічого не коштував; суфікс замінюється, а не накопичується.
  const r3 = await $.classic.UserPromptSubmit({
    ...BASE,
    session_title: 'Моя сесія · ≈$1.23 · +$0.73',
  })
  expect(r3.sessionTitle).toBe('Моя сесія · ≈$1.23 · +$0.00')

  // Без назви — хай генерує застосунок.
  const r4 = await $.classic.UserPromptSubmit({ ...BASE })
  expect(r4.sessionTitle).toBe(undefined)

  const r = await $.command.run(TOKENS)
  expect(r.text).toContain('Усього: 62k (2 запитів)')
  expect(r.text).toContain('З них сабагенти: 8.5k')
  expect(r.text).toContain('Вартість (оцінка): $1.23')
  expect(r.text).toContain('Ходи (3): █▁▁')
  expect(r.text).toMatch(/\$ 0\.73 +62k/)
  expect(r.isTextDisplayOnly).toBe(true)

  await $.command.run({ ...TOKENS, args: 'reset' })
  const after = await $.command.run(TOKENS)
  expect(after.text).not.toContain('Ходи')
})
