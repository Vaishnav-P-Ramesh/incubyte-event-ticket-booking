import { createClient, type Client, type Transaction } from '@libsql/client/web';
import { setTimeout as delay } from 'node:timers/promises';
import type { Binding, Database, DatabaseQuery } from './database.js';

function queries(client: Pick<Client, 'execute' | 'executeMultiple'>): DatabaseQuery {
  return {
    async all<Row>(sql: string, ...args: Binding[]) {
      return (await client.execute({ sql, args })).rows as Row[];
    },
    async first<Row>(sql: string, ...args: Binding[]) {
      return (await client.execute({ sql, args })).rows[0] as Row | undefined;
    },
    async run(sql, ...args) {
      return (await client.execute({ sql, args })).rowsAffected;
    },
    script: sql => client.executeMultiple(sql),
  };
}

async function beginWrite(client: Client): Promise<Transaction> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await client.transaction('write');
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)
        || !/^SQLITE_(BUSY|LOCKED)/.test(String(error.code)) || attempt >= 5) throw error;
      await delay(20 * 2 ** attempt + Math.random() * 20);
    }
  }
}

export function hostedDatabase(): Database {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN must both be configured.');
  const client = createClient({ url, authToken });

  return {
    ...queries(client),
    async transaction(work) {
      const transaction = await beginWrite(client);
      try {
        const result = await work(queries(transaction));
        await transaction.commit();
        return result;
      } catch (error) {
        if (!transaction.closed) await transaction.rollback();
        throw error;
      } finally {
        transaction.close();
      }
    },
    close: () => client.close(),
  };
}
