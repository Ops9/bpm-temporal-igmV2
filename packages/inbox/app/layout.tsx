import type { ReactNode } from 'react';

export const metadata = {
  title: 'BPM Inbox — IGM KYC',
  description: 'HITL task inbox backed by Temporal',
};

export default function RootLayout({ children }: { children: ReactNode }): JSX.Element {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
          background: '#f7f8fa',
          color: '#1f2937',
        }}
      >
        <header
          style={{
            background: '#0b1f3a',
            color: 'white',
            padding: '12px 24px',
            borderBottom: '1px solid #1f3a5f',
          }}
        >
          <strong>BPM Inbox</strong>{' '}
          <span style={{ opacity: 0.7, marginLeft: 12 }}>IGM Financial · KYC/NIGO Demo</span>
        </header>
        <main style={{ padding: '24px', maxWidth: 1100, margin: '0 auto' }}>{children}</main>
      </body>
    </html>
  );
}
