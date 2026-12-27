#!/usr/bin/env node
'use strict';

const { runCli } = require('../lib/cli');

const code = runCli(process.argv.slice(2));
// Support sync return; if a Promise ever appears, handle it.
Promise.resolve(code).then((exitCode) => {
  process.exitCode = exitCode;
});
