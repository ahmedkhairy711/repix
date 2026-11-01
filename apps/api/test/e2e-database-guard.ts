/**
 * E2E suites delete every row. Without an explicit DATABASE_URL the app falls back to
 * `apps/api/.env`, which is the development database, so refuse to start unless the target
 * is clearly disposable: a database named `*_test`, or a CI service database.
 */
export default function guardE2eDatabase(): void {
  if (process.env.CI === 'true') {
    return;
  }
  const url = process.env.DATABASE_URL;
  const database = url ? new URL(url).pathname.slice(1) : '';
  if (!database.endsWith('_test')) {
    throw new Error(
      'E2E tests delete every row. Set DATABASE_URL to a database whose name ends in _test, ' +
        'for example postgresql://repix:repix@localhost:5433/repix_test?schema=public',
    );
  }
}
