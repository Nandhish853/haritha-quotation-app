/**
 * CLI Utility for Administrators to list store accounts or reset a store/admin username & password.
 *
 * Usage:
 *   npx -y tsx scripts/manage_credentials.ts list
 *   npx -y tsx scripts/manage_credentials.ts reset <accountId> <newPassword> [newUsername]
 *
 * accountId values: admin, whitefield, battarahalli, basavanagudi, hoskote, kolar
 */
import { getAllStoreAccounts, getDb, updateStoreAccountCredentials } from '../src/lib/db';

async function main() {
  getDb();

  const [, , cmd, accountId, newPassword, newUsername] = process.argv;

  if (cmd === 'list') {
    const accounts = await getAllStoreAccounts();
    console.table(
      accounts.map((a) => ({
        id: a.id,
        username: a.username,
        role: a.role,
        storeId: a.storeId,
        storeName: a.storeName,
        isActive: a.isActive,
        updatedAt: a.updatedAt,
      }))
    );
    process.exit(0);
  }

  if (cmd === 'reset' && accountId && newPassword) {
    const updated = await updateStoreAccountCredentials(accountId, {
      newPassword,
      newUsername: newUsername || undefined,
    });
    console.log('Updated account:', updated);
    process.exit(0);
  }

  console.error('Usage:');
  console.error('  npx -y tsx scripts/manage_credentials.ts list');
  console.error('  npx -y tsx scripts/manage_credentials.ts reset <accountId> <newPassword> [newUsername]');
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
