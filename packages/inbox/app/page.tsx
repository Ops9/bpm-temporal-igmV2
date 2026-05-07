import Link from 'next/link';
import { listPendingTasks } from '../lib/listPendingTasks.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function InboxPage(): Promise<JSX.Element> {
  const tasks = await listPendingTasks();
  return (
    <section>
      <h1 style={{ marginTop: 0 }}>Pending tasks ({tasks.length})</h1>
      <p style={{ color: '#4b5563' }}>
        Workflows currently waiting on human review. Click to open and submit a decision.
      </p>
      {tasks.length === 0 ? (
        <div
          style={{
            padding: 24,
            background: 'white',
            borderRadius: 8,
            border: '1px dashed #cbd5e1',
            color: '#64748b',
          }}
        >
          No pending tasks. Run <code>pnpm seed</code> in a terminal to create example KYC cases.
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 12 }}>
          {tasks.map((t) => (
            <li
              key={t.workflowId}
              style={{
                background: 'white',
                border: '1px solid #e5e7eb',
                borderRadius: 8,
                padding: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div>
                  <Link
                    href={`/tasks/${encodeURIComponent(t.workflowId)}`}
                    style={{ fontWeight: 600, color: '#0b1f3a' }}
                  >
                    {t.caseId} — {t.payload.client.legalName}
                  </Link>
                  <div style={{ color: '#6b7280', fontSize: 13, marginTop: 4 }}>
                    Client {t.payload.clientId} · risk {t.payload.client.riskBand}
                  </div>
                </div>
                <div>
                  {t.payload.screening.nigoFlags.map((f) => (
                    <span
                      key={f}
                      style={{
                        background: '#fee2e2',
                        color: '#991b1b',
                        padding: '2px 8px',
                        borderRadius: 999,
                        fontSize: 12,
                        marginLeft: 4,
                      }}
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
