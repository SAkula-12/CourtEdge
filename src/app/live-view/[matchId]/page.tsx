import { UnavailableView } from "@/components/UnavailableView";

export default function LiveAccessUnavailablePage() {
  return (
    <UnavailableView
      title="Live spectator view"
      description="Live match links are unavailable. You can record a match on this device in GameTime."
      actionHref="/gametime"
      actionLabel="Open GameTime"
    />
  );
}
