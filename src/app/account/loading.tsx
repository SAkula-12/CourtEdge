import type { ReactNode } from 'react';
import styles from '@/components/account/account.module.css';

export default function AccountLoading(): ReactNode {
  return (
    <div className={`ce-page ${styles.page}`}>
      <h1 className="ce-title">CourtEdge account</h1>
      <p role="status" className={`${styles.description} mt-3`}>Loading account details…</p>
    </div>
  );
}
