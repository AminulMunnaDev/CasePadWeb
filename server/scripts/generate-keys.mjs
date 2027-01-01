import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env');

const jwtSecret = crypto.randomBytes(32).toString('hex');
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519', {
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const escapedPrivateKey = privateKey.trim().replace(/\n/g, '\\n');

if (process.argv.includes('--init-env')) {
  if (fs.existsSync(envPath)) {
    console.log('.env already exists, skipping creation.');
  } else {
    const content = [
      'NODE_ENV=development',
      'PORT=4000',
      'DATABASE_URL="postgresql://postgres:postgres@localhost:5432/casepad?schema=public"',
      `JWT_SECRET="${jwtSecret}"`,
      `LICENSE_PRIVATE_KEY="${escapedPrivateKey}"`,
      'R2_ACCOUNT_ID=""',
      'R2_ACCESS_KEY=""',
      'R2_SECRET_KEY=""',
      'R2_BUCKET="casepad-documents"',
      'ADMIN_ORIGIN="http://localhost:5173"',
      'ADMIN_NAME="System Admin"',
      'ADMIN_PHONE="01700000000"',
      'ADMIN_PASSWORD="Admin@123456"',
      'DEFAULT_BKASH_NUMBER="01700000000"',
    ].join('\n') + '\n';
    fs.writeFileSync(envPath, content, 'utf8');
    console.log('Created .env with fresh JWT_SECRET and Ed25519 LICENSE_PRIVATE_KEY.');
  }
} else {
  console.log('JWT_SECRET:', jwtSecret);
  console.log('\nLICENSE_PRIVATE_KEY (for .env):');
  console.log(escapedPrivateKey);
  console.log('\nLICENSE_PUBLIC_KEY (embed in Android app):');
  console.log(publicKey.trim());
}
