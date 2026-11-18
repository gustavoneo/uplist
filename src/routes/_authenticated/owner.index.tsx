import { createFileRoute, redirect } from "@tanstack/react-router";

// The current administration screen stays at /master until it moves under /owner.
export const Route = createFileRoute("/_authenticated/owner/")({
  head: () => ({ meta: [{ title: "Owner — UpList" }, { name: "description", content: "Administração exclusiva da plataforma UpList." }, { property: "og:title", content: "Owner — UpList" }, { property: "og:description", content: "Administração global da plataforma UpList." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  beforeLoad: () => { throw redirect({ to: "/master" }); },
});
