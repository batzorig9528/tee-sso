import 'server-only';
import { Op, QueryTypes } from 'sequelize';
import { ServiceStatus, type AuditLogDto, type AuditResult, type DashboardStatsDto } from '@/shared/contracts';
import { getDb } from '@/server/db';
import { assertGlobal, type Actor } from './permissions';
import { toOperationDto } from './registry';

export async function getDashboardStats(actor: Actor): Promise<DashboardStatsDto> {
  assertGlobal(actor, 'platform.services.read');
  const { sequelize, models } = getDb();
  const [users, active, orgs, byStatus, failed, recent] = await Promise.all([
    models.User.count(),
    models.User.count({ where: { status: 'ACTIVE' } }),
    models.Organization.count({ where: { status: 'ACTIVE' } }),
    sequelize.query<{ status: string; n: string }>(`SELECT status, count(*) AS n FROM services GROUP BY status`, { type: QueryTypes.SELECT }),
    models.IntegrationJob.count({ where: { state: 'FAILED' } }),
    models.IntegrationJob.findAll({ where: { state: 'FAILED' }, order: [['updatedAt', 'DESC']], limit: 5 }),
  ]);
  const services = Object.fromEntries(ServiceStatus.map((s) => [s, 0])) as DashboardStatsDto['services'];
  for (const r of byStatus) services[r.status as keyof typeof services] = Number(r.n);
  return {
    users: { total: users, active },
    organizations: orgs,
    services,
    failedOperations: failed,
    recentFailures: recent.map(toOperationDto),
  };
}

export async function listAuditLogs(
  actor: Actor,
  params: { action?: string; result?: AuditResult; actorId?: string; targetId?: string; offset?: number; limit?: number },
) {
  assertGlobal(actor, 'platform.audit.read');
  const { models } = getDb();
  const where: Record<string | symbol, unknown> = {};
  if (params.action) where.action = { [Op.iLike]: `${params.action.replace(/[%_\\]/g, '\\$&')}%` };
  if (params.result) where.result = params.result;
  if (params.actorId) where.actorId = params.actorId;
  if (params.targetId) where.targetId = params.targetId;
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
  const offset = Math.max(params.offset ?? 0, 0);
  const { rows, count } = await models.AuditLog.findAndCountAll({
    where,
    include: [{ model: models.User, as: 'actor', attributes: ['email'] }],
    order: [['createdAt', 'DESC']],
    limit,
    offset,
  });
  const data: AuditLogDto[] = rows.map((r) => ({
    id: r.id,
    actorId: r.actorId,
    actorEmail: (r as unknown as { actor?: { email: string | null } }).actor?.email ?? null,
    action: r.action,
    targetType: r.targetType,
    targetId: r.targetId,
    organizationId: r.organizationId,
    result: r.result,
    requestId: r.requestId,
    metadata: r.metadata,
    createdAt: r.createdAt.toISOString(),
  }));
  return { data, page: { offset, limit, total: count } };
}
