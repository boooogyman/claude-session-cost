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

test('рахує токени і дописує їх у назву сесії', async ($, on) => {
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
  let usd = 0
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200_000 },
      rateLimits: [],
      cost: { usd },
    },
  }))
  on('classic.UserPromptSubmit', () => ({}))

  // Поки нічого не витрачено, назву не чіпає.
  const before = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія' })
  expect(before.sessionTitle).toBe(undefined)

  const step = { turnId: 't', index: 0, model: 'opus', messageCount: 1 }
  for await (const _ of $.turn.step(step)) void _
  for await (const _ of $.turn.step({ ...step, agentId: 'a1' })) void _
  usd = 1.234

  const r1 = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія' })
  expect(r1.sessionTitle).toBe('Моя сесія · ≈$1.23')
  // Старий суфікс (і токенний з попередньої версії) замінюється, а не накопичується.
  const r2 = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія · ≈$0.50' })
  expect(r2.sessionTitle).toBe('Моя сесія · ≈$1.23')
  const r2b = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія · 62k' })
  expect(r2b.sessionTitle).toBe('Моя сесія · ≈$1.23')
  usd = 42.37
  const r2c = await $.classic.UserPromptSubmit({ ...BASE, session_title: 'Моя сесія · ≈$1.23' })
  expect(r2c.sessionTitle).toBe('Моя сесія · ≈$42.4')
  // Без назви — хай генерує застосунок.
  const r3 = await $.classic.UserPromptSubmit({ ...BASE })
  expect(r3.sessionTitle).toBe(undefined)

  const r = await $.command.run({
    command: 'tokens',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(r.text).toContain('Усього: 62k (2 запитів)')
  expect(r.text).toContain('З них сабагенти: 8.5k')
  expect(r.text).toContain('Вартість (оцінка): $42.37')
  expect(r.isTextDisplayOnly).toBe(true)
})
