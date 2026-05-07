'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  workflowId: string;
  caseId: string;
}

export function DecisionForm({ workflowId, caseId }: Props): JSX.Element {
  const router = useRouter();
  const [verdict, setVerdict] = useState<'APPROVE' | 'APPROVE_WITH_EDITS' | 'REJECT'>('APPROVE');
  const [rationale, setRationale] = useState('');
  const [decidedBy, setDecidedBy] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(): void {
    setError(null);
    startTransition(async () => {
      const res = await fetch(`/api/tasks/${encodeURIComponent(workflowId)}/decision`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          verdict,
          rationale,
          decidedBy,
          ...(verdict === 'APPROVE_WITH_EDITS' && addressLine1
            ? { edits: { address: { line1: addressLine1 } } }
            : {}),
          caseId,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? `Submission failed (${res.status})`);
        return;
      }
      router.push('/');
      router.refresh();
    });
  }

  const labelStyle = { display: 'block', fontSize: 13, color: '#374151', marginTop: 12 };
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: 8,
    border: '1px solid #cbd5e1',
    borderRadius: 4,
    fontFamily: 'inherit',
    fontSize: 14,
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label style={labelStyle}>Decision</label>
      <select
        value={verdict}
        onChange={(e) => setVerdict(e.target.value as typeof verdict)}
        style={inputStyle}
      >
        <option value="APPROVE">Approve</option>
        <option value="APPROVE_WITH_EDITS">Approve with edits</option>
        <option value="REJECT">Reject</option>
      </select>

      {verdict === 'APPROVE_WITH_EDITS' && (
        <>
          <label style={labelStyle}>Updated address line 1</label>
          <input
            type="text"
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
            placeholder="e.g. 88 Bay St"
            style={inputStyle}
          />
        </>
      )}

      <label style={labelStyle}>Rationale</label>
      <textarea
        rows={3}
        value={rationale}
        onChange={(e) => setRationale(e.target.value)}
        required
        minLength={3}
        placeholder="Brief justification for the decision"
        style={inputStyle}
      />

      <label style={labelStyle}>Reviewer</label>
      <input
        type="text"
        value={decidedBy}
        onChange={(e) => setDecidedBy(e.target.value)}
        required
        placeholder="email or initials"
        style={inputStyle}
      />

      {error && (
        <p style={{ color: '#b91c1c', marginTop: 12, fontSize: 14 }}>{error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        style={{
          marginTop: 16,
          padding: '10px 20px',
          background: '#0b1f3a',
          color: 'white',
          border: 'none',
          borderRadius: 4,
          cursor: pending ? 'wait' : 'pointer',
          fontSize: 14,
        }}
      >
        {pending ? 'Submitting…' : 'Submit decision'}
      </button>
    </form>
  );
}
