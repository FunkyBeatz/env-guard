'use strict';

const { createColors } = require('./colors');

/**
 * @typedef {object} GuardResult
 * @property {string} envPath
 * @property {string} examplePath
 * @property {string[]} missing
 * @property {string[]} unused
 * @property {string[]} empty
 * @property {Array<{ key: string, reason: string, valuePreview: string }>} secrets
 * @property {Array<{ type: string, severity: string, file: string, message: string }>} gitIssues
 * @property {boolean} strict
 * @property {boolean} envExists
 * @property {boolean} exampleExists
 */

/**
 * Determine whether the result should fail the process.
 * @param {GuardResult} result
 */
function summarize(result) {
  const errors = [];
  const warnings = [];

  if (!result.exampleExists) {
    errors.push(`Example file not found: ${result.examplePath}`);
  }
  if (!result.envExists) {
    errors.push(`Env file not found: ${result.envPath}`);
  }

  for (const key of result.missing || []) {
    errors.push(`Missing key in ${result.envPath}: ${key}`);
  }
  for (const key of result.empty || []) {
    errors.push(`Empty key in ${result.envPath}: ${key}`);
  }
  for (const secret of result.secrets || []) {
    errors.push(
      `Possible real secret in ${result.examplePath}: ${secret.key} (${secret.reason})`
    );
  }
  for (const issue of result.gitIssues || []) {
    errors.push(issue.message);
  }

  for (const key of result.unused || []) {
    const msg = `Unused/extra key in ${result.envPath}: ${key}`;
    if (result.strict) errors.push(msg);
    else warnings.push(msg);
  }

  return {
    errors,
    warnings,
    ok: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
  };
}

/**
 * Render a human-readable colorized report.
 * @param {GuardResult} result
 * @param {{ noColor?: boolean, quiet?: boolean, stream?: NodeJS.WriteStream }} [options]
 */
function formatReport(result, options = {}) {
  const c = createColors(options);
  const summary = summarize(result);
  const lines = [];

  if (options.quiet) {
    return summary.ok ? '' : `${c.red('env-guard')}: ${summary.errorCount} error(s)\n`;
  }

  lines.push(c.bold(c.cyan('env-guard')) + c.dim(' — .env safety check'));
  lines.push(c.dim(`env: ${result.envPath}  |  example: ${result.examplePath}`));
  lines.push('');

  const section = (title, items, colorFn) => {
    if (!items.length) return;
    lines.push(colorFn(c.bold(title)));
    for (const item of items) {
      lines.push(`  ${colorFn('•')} ${item}`);
    }
    lines.push('');
  };

  section('Errors', summary.errors, c.red);
  section('Warnings', summary.warnings, c.yellow);

  if (summary.ok && summary.warningCount === 0) {
    lines.push(c.green('✓ All checks passed'));
  } else if (summary.ok) {
    lines.push(
      c.yellow(`⚠ Passed with ${summary.warningCount} warning(s)`) +
        c.dim(' (use --strict to fail)')
    );
  } else {
    lines.push(
      c.red(
        `✗ Failed with ${summary.errorCount} error(s)` +
          (summary.warningCount ? `, ${summary.warningCount} warning(s)` : '')
      )
    );
  }

  return `${lines.join('\n')}\n`;
}

/**
 * @param {GuardResult} result
 */
function formatJson(result) {
  const summary = summarize(result);
  return `${JSON.stringify(
    {
      ok: summary.ok,
      env: result.envPath,
      example: result.examplePath,
      missing: result.missing,
      unused: result.unused,
      empty: result.empty,
      secrets: result.secrets,
      git: result.gitIssues,
      errors: summary.errors,
      warnings: summary.warnings,
      strict: Boolean(result.strict),
    },
    null,
    2
  )}\n`;
}

module.exports = {
  summarize,
  formatReport,
  formatJson,
};
