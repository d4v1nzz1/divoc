import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isBackupFilename, listBackups, openBackup } from './backups.service'

let directory = ''

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'divoc-backups-'))
  process.env.BACKUP_DIR = directory
})

afterEach(async () => {
  delete process.env.BACKUP_DIR
  await rm(directory, { recursive: true, force: true })
})

describe('backups service', () => {
  it('rejects traversal and unexpected names', () => {
    expect(isBackupFilename('../secret.sql.gz')).toBe(false)
    expect(isBackupFilename('divoc_20260729_020000.sql.gz')).toBe(true)
  })

  it('lists only complete files with a matching checksum', async () => {
    const filename = 'divoc_20260729_020000.sql.gz'
    const content = Buffer.from('valid compressed fixture')
    const checksum = createHash('sha256').update(content).digest('hex')
    await writeFile(path.join(directory, filename), content)
    await writeFile(path.join(directory, `${filename}.sha256`), `${checksum}  ${filename}\n`)
    await writeFile(path.join(directory, 'divoc_20260729_030000.sql.gz.partial'), content)

    const files = await listBackups()
    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({ filename, checksum, integrity: 'verified', size: content.length })
    const opened = await openBackup(filename)
    expect(opened.metadata.filename).toBe(filename)
  })

  it('hides a backup whose checksum does not match', async () => {
    const filename = 'divoc_20260729_020000.sql.gz'
    await writeFile(path.join(directory, filename), 'tampered')
    await writeFile(path.join(directory, `${filename}.sha256`), `${'0'.repeat(64)}  ${filename}\n`)
    expect(await listBackups()).toEqual([])
    await expect(openBackup(filename)).rejects.toMatchObject({ statusCode: 404 })
  })
})
