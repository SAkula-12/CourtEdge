import { UnavailableView } from "@/components/UnavailableView";

export default function LearnPage() {
  return (
    <UnavailableView
      title="Learn"
      description="Lessons, drills, and coaching are unavailable."
      actionHref="/gametime"
      actionLabel="Open GameTime"
    />
  );
}
