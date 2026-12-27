# env-guard

Zero-dependency Node.js CLI that checks `.env` against `.env.example` before git commits.

Catch missing keys, undocumented extras, accidental real secrets in example files, and unsafe git tracking — with a one-line pre-commit hook.

## Quickstart

```bash
npx env-guard
```

Or install a pre-commit hook once:

```bash
npx env-guard init
```

Requires **Node.js >= 18**. No runtime or development dependencies.

## Features

- **Missing keys** — present in `.env.example` but absent (or empty) in `.env`
- **Unused keys** — present in `.env` but not documented in `.env.example`
- **Secret leak detection** — flags likely real credentials in `.env.example` (`sk_live_`, `sk-`, `ghp_`, `gho_`, `AKIA`, `xoxb-`, `xoxp-`, JWTs, private keys, DB URLs with passwords, high-entropy tokens) while ignoring placeholders (`your_key_here`, `changeme`, `example`, `xxx`, `<...>`, `TODO`, booleans, ports, localhost URLs, masked values like `sk_live_xxxx…` / `AKIA0000…`, and filesystem paths)
- **Git safety** — warns if `.env` / `.env.*` (except `.env.example` / `.env.sample` / `.env.template`) is tracked or staged, or if `.env` is not gitignored
- **Safe hook install** — `env-guard init` inserts a managed block right after the shebang in `.git/hooks/pre-commit` without clobbering existing hooks

## Pre-commit hook

```bash
# Install (idempotent; preserves other hook content)
npx env-guard init

# Remove only the env-guard block
npx env-guard init --remove
# or
npx env-guard uninstall
```

## Flags

| Flag | Description |
| --- | --- |
| `--env <path>` | Path to env file (default: `.env`) |
| `--example <path>` | Path to example file (default: `.env.example`) |
| `--strict` | Fail on warnings (e.g. unused keys) |
| `--json` | Machine-readable JSON output |
| `--quiet` | Minimal output |
| `--no-color` | Disable ANSI colors |
| `--skip-git` | Skip git tracking / gitignore checks |
| `--allow-empty` | Do not treat empty `.env` values as missing |
| `-h, --help` | Show help |
| `-v, --version` | Show version |

Colors respect `NO_COLOR` and non-TTY streams. Set `FORCE_COLOR=1` to force colors.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | All checks passed |
| `1` | Errors found (or warnings under `--strict`) |
| `2` | Usage / configuration error (bad flags, missing example file) |

## Sample output

```text
env-guard — .env safety check
env: .env  |  example: .env.example

Errors
  • Missing key in .env: DATABASE_URL
  • Possible real secret in .env.example: STRIPE_KEY (Stripe live key)
  • .env is staged for commit

Warnings
  • Unused/extra key in .env: LEGACY_TOKEN

✗ Failed with 3 error(s), 1 warning(s)
```

Clean run:

```text
env-guard — .env safety check
env: .env  |  example: .env.example

✓ All checks passed
```

## Programmatic use

```js
const { runCheck, summarize } = require('env-guard');

const result = runCheck({ cwd: process.cwd(), strict: true });
const { ok, errors, warnings } = summarize(result);
```

## License

MIT © FunkyBeatz
