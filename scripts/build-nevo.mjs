// Turns RIVM's NEVO table into the small list match-nevo needs.
//
//   node scripts/build-nevo.mjs [path/to/NEVO2025_v9.0.csv]
//
// NEVO (https://www.rivm.nl/en/dutch-food-composition-database) is free to use,
// unchanged and with its source and version. So the values are copied as they
// are; only the columns we use are kept. Download the CSV yourself from RIVM
// (it asks you to accept the terms) and put it in data/nevo/, which git ignores.

import { readFileSync, writeFileSync } from 'node:fs'

const input = process.argv[2] ?? 'data/nevo/NEVO2025_v9.0.csv'
const output = 'supabase/functions/match-nevo/nevo.json'

// Pipe-separated, every value in quotes or empty, decimals with a comma.
const [header, ...lines] = readFileSync(input, 'utf8').trim().split(/\r?\n/)
const columns = header.split('|').map(unquote)
const column = (name) => {
  const index = columns.indexOf(name)
  if (index === -1) throw new Error(`Column "${name}" not found: is this a NEVO CSV?`)
  return index
}
const at = {
  version: column('NEVO-versie/NEVO-version'),
  code: column('NEVO-code'),
  name: column('Voedingsmiddelnaam/Dutch food name'),
  english: column('Engelse naam/Food name'),
  synonym: column('Synoniem'),
  quantity: column('Hoeveelheid/Quantity'),
  kcal: column('ENERCC (kcal)'),
  protein: column('PROT (g)'),
  carbs: column('CHO (g)'), // "available" carbohydrates, as on Dutch labels
  fat: column('FAT (g)'),
}

const foods = []
let skipped = 0
for (const line of lines) {
  const cells = line.split('|').map(unquote)
  // The app counts in grams for now; drinks per 100 ml come with that feature.
  if (cells[at.quantity] !== 'per 100g') {
    skipped++
    continue
  }
  foods.push({
    code: Number(cells[at.code]),
    name: cells[at.name],
    synonym: cells[at.synonym] || undefined,
    english: cells[at.english],
    kcal: number(cells[at.kcal]),
    protein: number(cells[at.protein]),
    carbs: number(cells[at.carbs]),
    fat: number(cells[at.fat]),
  })
}

const version = unquote(lines[0].split('|')[at.version]) // "NEVO-Online 2025 9.0"
writeFileSync(output, `${JSON.stringify({ source: `${version}, RIVM, Bilthoven`, foods })}\n`)
console.log(`${foods.length} foods to ${output} (${skipped} per 100 ml left out)`)

function unquote(cell) {
  return cell.replace(/^"|"$/g, '').trim()
}

function number(cell) {
  const value = Number(cell.replace(',', '.'))
  if (cell === '' || !Number.isFinite(value)) throw new Error(`Not a number: "${cell}"`)
  return value
}
