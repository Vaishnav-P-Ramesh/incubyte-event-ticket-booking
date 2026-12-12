import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';

test('a rolled-back transaction cannot roll back another request on the same connection', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'eventline-db-'));
  const native = new DatabaseSync(join(directory, 'test.sqlite'));
  try {
    native.exec('CREATE TABLE changes (value TEXT NOT NULL)');
    const { localDatabase } = await import('../../server/database');
    const db = localDatabase(native);
    const started = Promise.withResolvers<void>();
    const allowRollback = Promise.withResolvers<void>();
    const failing = db.transaction(async transaction => {
      await transaction.run('INSERT INTO changes (value) VALUES (?)', 'from aborted transaction');
      started.resolve();
      await allowRollback.promise;
      throw new Error('abort this request');
    });
    const rolledBack = expect(failing).rejects.toThrow('abort this request');
    await started.promise;
    const separateWrite = db.run('INSERT INTO changes (value) VALUES (?)', 'from separate request');
    await Promise.resolve();
    allowRollback.resolve();
    await rolledBack;
    await separateWrite;
    expect(native.prepare('SELECT value FROM changes').all()).toEqual([{ value: 'from separate request' }]);
  } finally {
    native.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
