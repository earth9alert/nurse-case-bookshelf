#!/usr/bin/env node
// Decrypt a weekly cloud backup into a .json file the app can import (☰ → นำเข้าข้อมูล).
//
// Usage: node scripts/decrypt-backup.mjs <nurse-cases-backup-YYYY-MM-DD.json.gz.enc>
// The password is read from BACKUP_PASSWORD, or asked for interactively.
import { readFile, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'
import { decryptBackup } from './backup-crypto.mjs'

const input = process.argv[2]
if (!input) {
  console.error('Usage: node scripts/decrypt-backup.mjs <backup.json.gz.enc>')
  process.exit(1)
}

let password = process.env.BACKUP_PASSWORD
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  password = await rl.question('Backup password: ')
  rl.close()
}

try {
  const json = decryptBackup(await readFile(input), password)
  const output = input.replace(/\.json\.gz\.enc$|\.enc$/, '') + (input.endsWith('.json.gz.enc') ? '.json' : '.decrypted.json')
  await writeFile(output, json)
  const { cases } = JSON.parse(json.toString('utf8'))
  console.log(`✓ ${cases.length} cases → ${output}`)
  console.log('  Import it in the app: ☰ → นำเข้าข้อมูล')
} catch (err) {
  console.error(`✗ ${err.message}`)
  process.exit(1)
}
