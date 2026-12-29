import 'dotenv/config';

export const Config = process.env as {
  PORT: string,
  ENCRYPTION_KEY: string,
  TOKEN_ISSUER: string,
  SQLITE_DB_PATH: string,
  REDIS_URL: string,
  POSTGRESQL_URL: string
};

if (
  !Config.PORT ||
  !Config.ENCRYPTION_KEY ||
  !Config.SQLITE_DB_PATH ||
  !Config.TOKEN_ISSUER ||
  !Config.REDIS_URL ||
  !Config.POSTGRESQL_URL
){
  throw new Error('Missing env variables');
}
