import { createFileRoute, redirect } from "@tanstack/react-router";

// Future OWNER area; the current administration screen stays at /master until it moves here.
export const Route = createFileRoute("/_authenticated/owner")({
  beforeLoad: () => { throw redirect({ to: "/master" }); },
});
