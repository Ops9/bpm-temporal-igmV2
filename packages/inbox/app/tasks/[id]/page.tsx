import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTemporalClient } from '../../../lib/temporal.js';
import { DecisionForm } from './DecisionForm.js';
import type { HumanTaskPayload } from '@bpm/shared';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: { id: string };
}

export default async function TaskDetailPage({ params }: PageProps): Promise<JSX.Element> {
  const workflowId = decodeURIComponent(params.id);
  const client = await getTemporalClient();
  const handle = client.workflow.getHandle(workflowId);

  let payload: HumanTaskPayload | null = null;
  try {
    payload = await handle.query<HumanTaskPayload | null>('pendingHumanTask');
  } catch {
    notFound();
  }
  if (!payload) notFound();

  return (
    <section>
      <Link href="/" style={{ color: '#0b1f3a', textDecoration: 'none' }}>
        ← All tasks
      </Link>
      <h1 style={{ marginTop: 12 }}>
        {payload.caseId} — {payload.client.legalName}
      </h1>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 24,
          marginTop: 16,
        }}
      >
        <div style={{ background: 'white', borderRadius: 8, padding: 16, border: '1px solid #e5e7eb' }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Client profile</h2>
          <dl style={{ display: 'grid', gridTemplateColumns: '120px 1fr', rowGap: 4, fontSize: 14 }}>
            <dt>Client ID</dt><dd>{payload.client.clientId}</dd>
            <dt>Legal name</dt><dd>{payload.client.legalName}</dd>
            <dt>Address</dt>
            <dd>
              {payload.client.address.line1}, {payload.client.address.city},{' '}
              {payload.client.address.postalCode} {payload.client.address.country}
            </dd>
            <dt>Gov ID</dt>
            <dd>
              {payload.client.govId.type} {payload.client.govId.number}{' '}
              (exp {payload.client.govId.expiresOn})
            </dd>
            <dt>Risk band</dt><dd>{payload.client.riskBand}</dd>
            <dt>Source</dt><dd>{payload.client.source}</dd>
          </dl>
        </div>

        <div style={{ background: 'white', borderRadius: 8, padding: 16, border: '1px solid #e5e7eb' }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Screening result</h2>
          <div style={{ marginBottom: 12 }}>
            {payload.screening.nigoFlags.map((f) => (
              <span
                key={f}
                style={{
                  background: '#fee2e2',
                  color: '#991b1b',
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontSize: 12,
                  marginRight: 4,
                }}
              >
                {f}
              </span>
            ))}
          </div>
          <p style={{ fontSize: 14, color: '#374151' }}>{payload.screening.rationale}</p>
          <details style={{ fontSize: 13, color: '#6b7280' }}>
            <summary>Model trace</summary>
            <pre style={{ background: '#f3f4f6', padding: 8, borderRadius: 4, overflow: 'auto' }}>
              {JSON.stringify(payload.screening.modelTrace, null, 2)}
            </pre>
          </details>
        </div>
      </div>

      <div style={{ marginTop: 24, background: 'white', borderRadius: 8, padding: 16, border: '1px solid #e5e7eb' }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Decision</h2>
        <DecisionForm workflowId={workflowId} caseId={payload.caseId} />
      </div>
    </section>
  );
}
