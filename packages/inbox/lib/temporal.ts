import 'server-only';
import { Client, Connection } from '@temporalio/client';

let cached: Client | null = null;

export async function getTemporalClient(): Promise<Client> {
  if (cached) return cached;
  const connection = await Connection.connect({
    address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233',
  });
  cached = new Client({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
  });
  return cached;
}
