import { UnavailableView } from "@/components/UnavailableView";

export default function DataPage() {
  return (
    <UnavailableView
      title="My Tennis"
      description="Match history and performance analysis are unavailable."
      actionHref="/gametime"
      actionLabel="Open GameTime"
    />
  );
}
