import { Shield } from 'lucide-react';
import Link from 'next/link';

export default function ParentApprovalPage() {
  return (
    <main className="p-6 md:p-10 max-w-2xl mx-auto space-y-4">
      <Shield size={32} className="text-violet-400" aria-hidden="true" />
      <h1 className="text-2xl font-bold text-white">Parent or guardian approval</h1>
      <p className="text-sm text-slate-400">
        Verified approval is unavailable. Junior profiles can still be used on this device,
        with location and profile sharing disabled.
      </p>
      <Link href="/profile" className="text-sm font-semibold text-blue-300 underline">
        Return to profile
      </Link>
    </main>
  );
}
