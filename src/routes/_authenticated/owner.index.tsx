import { createFileRoute, redirect } from "@tanstack/react-router";

// The current administration screen stays at /master until it moves under /owner.
export const Route = createFileRoute("/_authenticated/owner/")({
  beforeLoad: () => { throw redirect({ to: "/master" }); },
});
