# env-guard

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-brightgreen)](https://nodejs.org)
[![Zero Deps](https://img.shields.io/badge/deps-0-success)](#is-it-safe)
[![CI](https://github.com/FunkyBeatz/env-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/FunkyBeatz/env-guard/actions/workflows/ci.yml)

**Catch broken `.env` files before you commit them.**

`env-guard` compares your `.env` to `.env.example`, flags missing keys and accidental secrets, and can install a tiny pre-commit hook so you do not push a mess. It is a small Node.js CLI with zero install and zero dependencies.

## Paste this in your terminal

No install needed. Just run:

```bash
npx github:FunkyBeatz/env-guard
```

Want it to run automatically before every commit?

```bash
npx github:FunkyBeatz/env-guard init
```

## Try it in 30 seconds

Drop these two files in an empty folder (fake values only):

`.env.example`

```env
DATABASE_URL=postgres://user:pass@localhost:5432/myapp
API_KEY=your-api-key-here
PORT=3000
DEBUG=false
NEW_FEATURE_FLAG=
```

`.env`

```env
DATABASE_URL=postgres://user:pass@localhost:5432/myapp
API_KEY=dev-api-key-not-real
PORT=3000
LEGACY_TOKEN=old-token-value
```

Then run:

```bash
npx github:FunkyBeatz/env-guard
```

You should see exit code `1` and:

```text
env-guard - .env safety check
env: .env  |  example: .env.example

Errors
  • Missing key in .env: DEBUG
  • Missing key in .env: NEW_FEATURE_FLAG

Warnings
  • Unused/extra key in .env: LEGACY_TOKEN

✗ Failed with 2 error(s), 1 warning(s)
```

Missing `DEBUG` / `NEW_FEATURE_FLAG` are errors; leftover `LEGACY_TOKEN` is a warning (use `--strict` if you want that to fail too).

## When you need this

- You copied a new teammate's `.env.example`, spun up the app, and only then noticed half the keys were missing.
- You almost committed a real API key into `.env.example` because the placeholder looked "close enough."
- Your `.env` keeps growing with random extras nobody documented, and `--strict` CI (or your future self) is about to yell.

## What you will see

Clean run:

```text
env-guard - .env safety check
env: .env  |  example: .env.example

✓ All checks passed
```

Something is off:

```text
env-guard - .env safety check
env: .env  |  example: .env.example

Errors
  • Missing key in .env: DATABASE_URL
  • Possible real secret in .env.example: STRIPE_KEY (Stripe live key)

Warnings
  • Unused/extra key in .env: LEGACY_TOKEN

✗ Failed with 2 error(s), 1 warning(s)
```

## The only 3 commands you need

| What you want | Command |
| --- | --- |
| Check `.env` vs `.env.example` right now | `npx github:FunkyBeatz/env-guard` |
| Install the pre-commit hook | `npx github:FunkyBeatz/env-guard init` |
| Remove the hook | `npx github:FunkyBeatz/env-guard uninstall` |

## Is it safe?

- **100% local.** It only reads files in your repo and talks to local `git`. No network calls for the check itself.
- **Zero dependencies.** No runtime deps, no dev deps, nothing to audit or supply-chain worry about.
- **No login or tracking.** No accounts, no telemetry, no phone-home.

## If something goes wrong

| What happened | Quick fix |
| --- | --- |
| `npx: command not found` | Install Node.js 18+ from [nodejs.org](https://nodejs.org), then reopen your terminal. |
| `Example file not found` (exit `2`) | Add a `.env.example`, or point at yours with `--example path/to/file`. |
| `Example file not found: ...\.env.example` | Create `.env.example` in the project root (the folder you run the command from). |
| On Windows, the file is really named `.env.example.txt` with the extension hidden | Rename it to `.env.example`, or check with `Get-ChildItem -Force .env*`. |
| The example file lives somewhere else | Use `--example path/to/file` (and `--env path/to/.env` if needed). |
| `npm error could not determine executable to run` | You ran `npx env-guard`, which is a different npm package; use `npx github:FunkyBeatz/env-guard`. |
| Hook never seems to run | Re-run `npx github:FunkyBeatz/env-guard init` (it inserts after the shebang). Confirm `.git/hooks/pre-commit` exists and is executable. |
| Passes locally but you wanted extras to fail | Use `npx github:FunkyBeatz/env-guard --strict` so unused/extra `.env` keys become errors. |

<details>
<summary><strong>Power user flags &amp; API (click to expand)</strong></summary>

### Flags

| Flag | Description |
| --- | --- |
| `--env <path>` | Path to env file (default: `.env`) |
| `--example <path>` | Path to example file (default: `.env.example`) |
| `--strict` | Treat warnings (unused keys) as errors |
| `--json` | Machine-readable JSON output |
| `--quiet` | Minimal output |
| `--no-color` | Disable ANSI colors |
| `--skip-git` | Skip git tracking / gitignore checks |
| `--allow-empty` | Do not treat empty `.env` values as missing |
| `-h, --help` | Show help |
| `-v, --version` | Show version |

Colors respect `NO_COLOR` and non-TTY streams. Set `FORCE_COLOR=1` to force colors.

Also available: `npx github:FunkyBeatz/env-guard init --remove` (same as `uninstall`).

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | All checks passed |
| `1` | Errors found (or warnings under `--strict`) |
| `2` | Usage / configuration error (bad flags, missing example file) |

### Programmatic API

```js
const {
  runCheck,
  summarize,
  formatReport,
  formatJson,
  parseEnv,
  parseEnvFile,
  compareKeys,
  isPlaceholder,
  inspectSecretValue,
  findSecretsInExample,
  checkGitSafety,
  isSensitiveEnvFile,
  installHook,
  removeHook,
  createColors,
  runCli,
  parseArgs,
} = require('env-guard');

const result = runCheck({ cwd: process.cwd(), strict: true });
const { ok, errors, warnings } = summarize(result);

// Or drive the CLI from code:
// const code = runCli(['--strict', '--json'], { cwd: process.cwd() });
```

`runCheck(options)` accepts: `cwd`, `envPath`, `examplePath`, `strict`, `treatEmptyAsMissing`, `skipGit`, plus optional `fs` / `execGit` overrides for tests.

</details>

MIT © FunkyBeatz
