import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

// The supplied color wordmark is the source of truth for the web applications.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = await readFile(resolve(root, 'apps/cdivoc-web/public/divoc-wordmark.svg'), 'utf8')
// Crop to the original D and its arrows, preserving the supplied vector artwork.
const icon = source.replace('viewBox="0 26 347.39 88"', 'viewBox="0 26 88 88"')
if (icon === source) throw new Error('Unexpected DIVOC wordmark viewBox')

for (const app of ['cdivoc-web', 'divoc-ops', 'midivoc-client', 'divoc-drivers', 'divoc-passenger']) {
  const publicDir = resolve(root, 'apps', app, 'public')
  await mkdir(publicDir, { recursive: true })
  if (app !== 'cdivoc-web') await writeFile(resolve(publicDir, 'divoc-wordmark.svg'), source)
  await writeFile(resolve(publicDir, 'divoc-icon.svg'), icon)
}
