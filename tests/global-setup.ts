import { execSync } from 'child_process';
import { rmSync } from 'fs';

const files = ['test.db', 'test.db-journal'];

// Fresh, migrated database for every test run
export function setup() {
  files.forEach(f => rmSync(f, { force: true }));
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: 'file:./test.db' },
    stdio: 'pipe',
  });
}

export function teardown() {
  files.forEach(f => rmSync(f, { force: true }));
}
