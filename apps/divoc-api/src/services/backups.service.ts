import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { BackupFileDto } from '@divoc/shared-types'

const BACKUP_NAME = /^divoc_\d{8}_\d{6}\.sql\.gz$/

function backupDir(): string {
  return path.resolve(process.env.BACKUP_DIR ?? '/backups')
}

export function isBackupFilename(filename: string): boolean {
  return BACKUP_NAME.test(filename)
}

function resolveBackup(filename: string): string {
  if (!isBackupFilename(filename)) {
    throw Object.assign(new Error('Nombre de respaldo inválido'), { statusCode: 400 })
  }
  const root = backupDir()
  const resolved = path.resolve(root, filename)
  if (path.dirname(resolved) !== root) {
    throw Object.assign(new Error('Nombre de respaldo inválido'), { statusCode: 400 })
  }
  return resolved
}

async function sha256(filename: string): Promise<string> {
  const hash = createHash('sha256')
  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filename)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('end', resolve)
    stream.on('error', reject)
  })
  return hash.digest('hex')
}

async function metadata(filename: string): Promise<BackupFileDto | null> {
  const fullPath = resolveBackup(filename)
  try {
    const [info, expectedRaw, actual] = await Promise.all([
      stat(fullPath),
      readFile(`${fullPath}.sha256`, 'utf8'),
      sha256(fullPath),
    ])
    const expected = expectedRaw.trim().split(/\s+/)[0]?.toLowerCase()
    if (!expected || expected !== actual) return null
    return {
      filename,
      createdAt: info.mtime.toISOString(),
      size: info.size,
      checksum: actual,
      integrity: 'verified',
    }
  } catch {
    return null
  }
}

export async function listBackups(): Promise<BackupFileDto[]> {
  let entries: string[]
  try {
    entries = await readdir(backupDir())
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const files = (await Promise.all(entries.filter(isBackupFilename).map(metadata)))
    .filter((item): item is BackupFileDto => item !== null)
  return files.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function openBackup(filename: string): Promise<{ metadata: BackupFileDto; stream: NodeJS.ReadableStream }> {
  const item = await metadata(filename)
  if (!item) throw Object.assign(new Error('Respaldo no encontrado o con integridad inválida'), { statusCode: 404 })
  return { metadata: item, stream: createReadStream(resolveBackup(filename)) }
}
