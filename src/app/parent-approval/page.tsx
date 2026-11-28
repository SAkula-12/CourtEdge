import { Shield } from 'lucide-react';
import Link from 'next/link';

export default function ParentApprovalPage() {
  return (
    <div className="ce-panel mx-4 my-8 max-w-2xl md:mx-auto space-y-4 p-6 md:p-8">
      <Shield size={32} className="text-[#98a69d]" aria-hidden="true" />
      <h1 className="text-2xl font-bold text-white">Parent or guardian approval</h1>
      <p className="text-sm text-slate-400">
        Verified approval is unavailable. Junior profiles can still be used on this device,
        with location and profile sharing disabled.
      </p>
      <Link href="/profile" className="text-sm font-semibold text-[#c5f45b] underline">
        Return to profile
      </Link>
    </div>
  );
}
