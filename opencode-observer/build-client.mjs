// Concatenates client-src/*.js (in name order) into client.js and checks the syntax.
// Run: node build-client.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const src = join(here, 'client-src')
const parts = readdirSync(src).filter(f => f.endsWith('.js')).sort()
const code = parts.map(f => readFileSync(join(src, f), 'utf8')).join('')
new vm.Script(code, { filename: 'client.js' }) // throws SyntaxError on bad input
writeFileSync(join(here, 'client.js'), code)
console.log(`client.js: ${parts.length} parts, ${code.length} chars`)
