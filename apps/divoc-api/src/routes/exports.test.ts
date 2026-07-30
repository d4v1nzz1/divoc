import Fastify from 'fastify'
import jwt from '@fastify/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExportDataset } from '../services/export-renderer'

vi.mock('../services/export-renderer', () => ({
  renderPdf: vi.fn(async () => Buffer.from('%PDF-test')),
  renderXlsx: vi.fn(async () => Buffer.from('xlsx-test')),
}))

vi.mock('../services/exports.service', () => ({
  catalogForRole: vi.fn((role: string) => role === 'admin'
    ? [{ key: 'trips' }, { key: 'audit_logs' }]
    : [{ key: 'trips' }]),
  buildExport: vi.fn(),
  buildReservationLog: vi.fn(),
  buildItineraryLog: vi.fn(),
  exportedRows: vi.fn(() => 1),
  recordExport: vi.fn(),
}))

import { buildExport, recordExport } from '../services/exports.service'
import { exportRoutes } from './exports'

const report: ExportDataset = {
  title: 'Viajes',
  filename: 'viajes-2026-07-29',
  filters: {},
  summary: { Viajes: 1 },
  sheets: [{ name: 'Viajes', rows: [{ Folio: 'DIV-1' }] }],
}

async function app() {
  const instance = Fastify()
  await instance.register(jwt, { secret: 'test-secret-at-least-32-characters' })
  await instance.register(exportRoutes)
  return instance
}

function token(instance: Awaited<ReturnType<typeof app>>, role: 'admin' | 'ops') {
  return instance.jwt.sign({ sub: `${role}-1`, email: `${role}@test.mx`, role })
}

describe('export routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(buildExport).mockResolvedValue(report)
    vi.mocked(recordExport).mockResolvedValue()
  })

  it('requires authentication', async () => {
    const instance = await app()
    const response = await instance.inject({ method: 'GET', url: '/api/exports/catalog' })
    expect(response.statusCode).toBe(401)
    await instance.close()
  })

  it('prevents ops from exporting the admin-only audit report', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: '/api/exports/audit_logs?format=xlsx',
      headers: { authorization: `Bearer ${token(instance, 'ops')}` },
    })
    expect(response.statusCode).toBe(403)
    expect(buildExport).not.toHaveBeenCalled()
    await instance.close()
  })

  it('returns an Excel attachment and records the export', async () => {
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: '/api/exports/trips?format=xlsx&from=2026-07-01T00%3A00%3A00.000Z&to=2026-07-31T23%3A59%3A59.000Z',
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
    })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('application/vnd.openxmlformats')
    expect(response.headers['content-disposition']).toContain('viajes-2026-07-29.xlsx')
    expect(recordExport).toHaveBeenCalledWith('admin-1', expect.any(String), 'trips', 'xlsx', expect.any(Object), 1)
    await instance.close()
  })

  it('propagates a row-limit error as 413', async () => {
    vi.mocked(buildExport).mockRejectedValue(Object.assign(new Error('Reduce el periodo'), { statusCode: 413 }))
    const instance = await app()
    const response = await instance.inject({
      method: 'GET',
      url: '/api/exports/trips?format=pdf',
      headers: { authorization: `Bearer ${token(instance, 'admin')}` },
    })
    expect(response.statusCode).toBe(413)
    expect(response.json()).toMatchObject({ error: 'Reduce el periodo' })
    await instance.close()
  })
})
