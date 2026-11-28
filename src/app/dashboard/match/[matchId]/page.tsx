import { UnavailableView } from "@/components/UnavailableView";

export default function DashboardMatchPage() {
  return (
    <UnavailableView
      title="Match dashboard"
      description="Live match data is unavailable on this dashboard."
      actionHref="/gametime"
      actionLabel="Open GameTime"
    />
  );
}
