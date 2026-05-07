import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AuditEvent } from './types.js';

const DEFAULT_PATH = process.env.AUDIT_LOG_PATH ?? resolve(process.cwd(), 'feedback/ledger.jsonl');

let initialised = false;

async function ensureLog(path: string): Promise<void> {
  if (initialised) return;
  await mkdir(dirname(path), { recursive: true });
  initialised = true;
}

export async function appendAudit(
  event: Omit<AuditEvent, 'eventId' | 'ts'> & Partial<Pick<AuditEvent, 'eventId' | 'ts'>>,
  path: string = DEFAULT_PATH,
): Promise<AuditEvent> {
  await ensureLog(path);
  const full: AuditEvent = {
    eventId: event.eventId ?? randomUUID(),
    ts: event.ts ?? new Date().toISOString(),
    ...event,
  } as AuditEvent;
  await appendFile(path, JSON.stringify(full) + '\n', 'utf8');
  return full;
}

export async function tailAudit(limit = 100, path: string = DEFAULT_PATH): Promise<AuditEvent[]> {
  try {
    const raw = await readFile(path, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    return lines
      .slice(-limit)
      .map((l) => JSON.parse(l) as AuditEvent)
      .reverse();
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
}
