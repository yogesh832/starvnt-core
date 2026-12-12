import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';

const repl = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
const selected = process.argv.slice(2);
const suiteFiles = fs.readdirSync('tests').filter(f => f.endsWith('.test.ts') && (!selected.length || selected.includes(f)));
let failed = false;
function run(args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<number>(resolve => {
    const child = spawn(process.execPath, ['--import', 'tsx', ...args], { env, stdio: 'inherit' });
    child.once('error', () => resolve(1)); child.once('exit', code => resolve(code ?? 1));
  });
}
try {
  for (const file of suiteFiles) {
    const database = `invitation_test_${randomUUID().replaceAll('-', '')}`;
    const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: repl.getUri(database),
      JWT_SECRET: 'isolated-invitation-test-secret-only-not-for-production',
      ADMIN_PUBLIC_SETUP_ENABLED: 'true', BASE_PATH: '', APP_URL: 'http://localhost',
      ADMIN_BOOTSTRAP_EMAIL: '', ADMIN_BOOTSTRAP_PASSWORD: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '',
      PAYMENT_API_KEY: '', PAYMENT_API_SECRET: '', SMTP_PASS: '',
    };
    console.log(`\n=== Isolated MongoDB replica-set suite: ${file} ===`);
    if (await run(['scripts/prepare-database.ts'], env) || await run(['--test', `tests/${file}`], env)) failed = true;
  }
} finally { await repl.stop(); }
process.exitCode = failed ? 1 : 0;
