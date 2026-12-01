# session-tokens

Мод для Claude Code: показує вартість поточної сесії в її назві, наприклад
`Моя сесія · ≈$1.23`. Число оновлюється, коли ви надсилаєте повідомлення.
Це оцінка `/cost` за прайсовими цінами, а не рахунок; на підписці в межах плану
доларами нічого не списується.

Команди:

- `/tokens` — токени сесії детально (вхід, вихід, кеш, сабагенти), контекст і вартість;
  вивід бачите лише ви, у запити до моделі він не йде.
- `/tokens reset` — обнулити лічильник токенів.

Лічильник токенів рахує з моменту, коли мод завантажився; вартість у назві — за всю сесію.

## Встановлення

У терміналі, в сесії Claude Code:

```
/plugin install session-tokens --marketplace boooogyman/claude-session-cost
```

Відповісти `y` на «Add marketplace?», потім вибрати scope (Enter — user).

Зі звичайного shell:

```
claude plugin install session-tokens --marketplace boooogyman/claude-session-cost
```

У десктопному застосунку, де `/plugin` не працює: натиснути + біля поля вводу →
Plugins → Add marketplace з `boooogyman/claude-session-cost` → Add plugin.

Репозиторій приватний: встановлення спрацює лише для тих, хто має доступ до нього на
GitHub і в кого на комп'ютері вже є git-доступ до github.com (SSH-ключ або
`gh auth login`, потім `gh auth setup-git`).
