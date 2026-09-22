// Uses rollback-only transactions against the local development database.
// Run with tsx, using absolute paths for --env-file and this script.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { prisma } = require('../packages/db/src/index.ts');
const { deleteInternalUser } = require('../apps/divoc-api/src/services/internal-users.service.ts');
const url = new URL(process.env.DATABASE_URL);
assert(['localhost', '127.0.0.1'].includes(url.hostname), 'Local database required');
const transaction = prisma.$transaction.bind(prisma);
const rollback = new Error('ROLLBACK_TEST');
(async () => {
  for (const protectedDocument of [false, true]) {
    let verified = false;
    try {
      await transaction(async tx => {
        prisma.$transaction = async callback => callback(tx);
        const marker = randomUUID();
        const admin = await tx.user.create({ data: { name: marker, email: `admin-${marker}@example.test`, passwordHash: 'unused', role: 'admin' } });
        const driver = await tx.driver.create({ data: { name: marker, license: marker, modality: 'salary', profilePhoto: null } });
        const user = await tx.user.create({ data: { name: marker, email: `${marker}@example.test`, passwordHash: 'unused', role: 'driver', driverId: driver.id, profilePhoto: 'photo' } });
        await tx.refreshToken.create({ data: { userId: user.id, tokenHash: marker, expiresAt: new Date(Date.now() + 60000) } });
        if (protectedDocument) {
          await tx.quoteTermsTemplate.create({ data: { version: -Math.floor(Date.now() / 1000), inclusions: [], exclusions: [], createdById: user.id } });
          await assert.rejects(deleteInternalUser(user.id, user.email, admin.id, null), { statusCode: 409 });
          verified = true;
          throw rollback;
        }
        await assert.rejects(deleteInternalUser(admin.id, admin.email, admin.id, null), { statusCode: 409 });
        await assert.rejects(deleteInternalUser(user.id, 'wrong@example.test', admin.id, null), { statusCode: 409 });
        await deleteInternalUser(user.id, user.email, admin.id, null);
        assert.equal(await tx.user.findUnique({ where: { id: user.id } }), null);
        assert.equal(await tx.refreshToken.count({ where: { userId: user.id } }), 0);
        assert.equal((await tx.driver.findUniqueOrThrow({ where: { id: driver.id } })).profilePhoto, 'photo');
        const audit = await tx.auditLog.findFirstOrThrow({ where: { resourceId: user.id, action: 'DELETE' } });
        assert.equal(audit.userId, admin.id);
        assert.equal(audit.payload.email, user.email);
        verified = true;
        throw rollback;
      }, { isolationLevel: 'Serializable', timeout: 20000 });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally { prisma.$transaction = transaction; }
    assert(verified);
    console.log(JSON.stringify({ protectedDocument, verified, rolledBack: true }));
  }
})().finally(() => prisma.$disconnect()).catch(e => { console.error(e); process.exitCode = 1; });
