#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { inspect } from './dns.mjs'
import { run } from './io.mjs'

async function read(file) {
  try { return await readFile(file, 'utf8') }
  catch { throw new Error('Cannot read the input file.') }
}

try {
  const { output, code } = await run(process.argv.slice(2), read, inspect)
  process.stdout.write(output)
  process.exitCode = code
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
