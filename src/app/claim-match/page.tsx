import { UnavailableView } from "@/components/UnavailableView";

export default function ClaimMatchPage() {
  return (
    <UnavailableView
      title="Claim match"
      description="Match transfers between devices and accounts are unavailable."
      actionHref="/gametime"
      actionLabel="Open GameTime"
    />
  );
}
