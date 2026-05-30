import { prisma } from '@divoc/db'

export interface PublicServiceItem {
  id: string
  slug: string
  name: string
  description: string | null
  baseFare: { toNumber(): number } | null
  imageUrl: string | null
  order: number
}

export async function listPublicServices(): Promise<PublicServiceItem[]> {
  return prisma.serviceCatalog.findMany({
    where: { active: true },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      baseFare: true,
      imageUrl: true,
      order: true,
    },
    orderBy: { order: 'asc' },
  })
}
