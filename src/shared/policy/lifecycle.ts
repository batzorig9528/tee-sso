import type { ServiceStatus } from '@/shared/contracts';

/** Allowed service lifecycle transitions (README §6.2). Anything else is rejected. */
export const SERVICE_TRANSITIONS: Readonly<Record<ServiceStatus, readonly ServiceStatus[]>> = {
  DRAFT: ['PROVISIONING'],
  PROVISIONING: ['ACTIVE', 'ERROR'],
  ERROR: ['PROVISIONING'],
  ACTIVE: ['DISABLING'],
  DISABLING: ['DISABLED', 'ERROR'],
  DISABLED: ['PROVISIONING', 'ARCHIVED'],
  ARCHIVED: [],
};

export function canTransition(from: ServiceStatus, to: ServiceStatus): boolean {
  return SERVICE_TRANSITIONS[from].includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: ServiceStatus,
    readonly to: ServiceStatus,
  ) {
    super(`Service cannot move from ${from} to ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export function assertTransition(from: ServiceStatus, to: ServiceStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

/** Metadata may be edited in these states; ACTIVE edits go through re-provisioning. */
export function isEditable(status: ServiceStatus): boolean {
  return status === 'DRAFT' || status === 'ERROR' || status === 'DISABLED' || status === 'ACTIVE';
}

/** Only ACTIVE services are ever usable. Every other state is default-deny. */
export function isUsable(status: ServiceStatus): boolean {
  return status === 'ACTIVE';
}
