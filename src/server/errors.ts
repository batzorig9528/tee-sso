/** Domain error mapped to HTTP by API routes and to form messages by server actions. */
export class DomainError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 503,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export const notFound = (what: string) => new DomainError(404, 'NOT_FOUND', `${what} not found`);
export const forbidden = (message = 'Forbidden') => new DomainError(403, 'FORBIDDEN', message);
export const conflict = (message: string) => new DomainError(409, 'CONFLICT', message);
export const invalid = (message: string, details?: unknown) =>
  new DomainError(422, 'INVALID_PAYLOAD', message, details);
