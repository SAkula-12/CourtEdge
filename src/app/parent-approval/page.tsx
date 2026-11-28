import { UnavailableView } from "@/components/UnavailableView";

export default function ParentApprovalPage() {
  return (
    <UnavailableView
      title="Parent or guardian approval"
      description="Verified approval is unavailable. Junior profiles can still be used on this device, with location and profile sharing disabled."
      actionHref="/profile"
      actionLabel="Return to profile"
    />
  );
}
