import { buildPgPoolConfig, decodeDatabaseCaCert } from './prisma-ssl.util.js';

const SAMPLE_PEM = [
  '-----BEGIN CERTIFICATE-----',
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA',
  '-----END CERTIFICATE-----',
].join('\n');

describe('prisma-ssl.util', () => {
  it('decodes raw multiline PEM, escaped single-line PEM, and base64-encoded PEM', () => {
    expect(decodeDatabaseCaCert(SAMPLE_PEM)).toBe(SAMPLE_PEM);

    const escaped = SAMPLE_PEM.replaceAll('\n', '\\n');
    expect(decodeDatabaseCaCert(escaped)).toBe(SAMPLE_PEM);

    const base64 = Buffer.from(SAMPLE_PEM, 'utf8').toString('base64');
    expect(decodeDatabaseCaCert(base64)).toBe(SAMPLE_PEM);

    expect(decodeDatabaseCaCert('')).toBeNull();
    expect(decodeDatabaseCaCert('not-a-valid-cert')).toBeNull();
  });

  it('keeps default PoolConfig when no CA cert is provided', () => {
    const url = 'postgresql://repix:repix@localhost:5433/repix?schema=public';
    expect(buildPgPoolConfig(url, '')).toEqual({ connectionString: url });
  });

  it('strips sslmode from URL and attaches verified ssl.ca when DATABASE_CA_CERT is set', () => {
    const aivenUrl =
      'postgres://avnadmin:secret@pg-demo.aivencloud.com:21456/defaultdb?sslmode=require&schema=public';
    const config = buildPgPoolConfig(aivenUrl, Buffer.from(SAMPLE_PEM, 'utf8').toString('base64'));

    expect(config.connectionString).toBe(
      'postgres://avnadmin:secret@pg-demo.aivencloud.com:21456/defaultdb?schema=public',
    );
    expect(config.ssl).toEqual({
      ca: SAMPLE_PEM,
      rejectUnauthorized: true,
    });
  });
});
