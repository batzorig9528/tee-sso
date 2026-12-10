import { DataTypes, literal } from 'sequelize';
import type { MigrationFn } from '../migrator';

/**
 * Server-side web sessions for the SSO web (BFF). The browser cookie carries only a
 * random session handle; we store its SHA-256 here. OIDC tokens are kept server-side,
 * encrypted with AES-256-GCM — never in cookies, URLs or localStorage.
 */
export const up: MigrationFn = async ({ context: qi }) => {
  await qi.createTable('web_sessions', {
    id: { type: DataTypes.STRING(64), primaryKey: true, allowNull: false },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    /** Keycloak SSO session id (`sid`) — used for back-channel logout. */
    idp_session_id: { type: DataTypes.STRING(128), allowNull: true },
    tokens_encrypted: { type: DataTypes.TEXT, allowNull: false },
    access_token_expires_at: { type: DataTypes.DATE, allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    last_seen_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
    user_agent: { type: DataTypes.STRING(500), allowNull: true },
    ip_address: { type: DataTypes.STRING(64), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
  });
  await qi.addIndex('web_sessions', ['user_id']);
  await qi.addIndex('web_sessions', ['idp_session_id']);
  await qi.addIndex('web_sessions', ['expires_at']);
};

export const down: MigrationFn = async ({ context: qi }) => {
  await qi.dropTable('web_sessions');
};
