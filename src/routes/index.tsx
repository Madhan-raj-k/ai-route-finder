import { createFileRoute } from "@tanstack/react-router";
import { RouteFinder } from "@/components/route-finder";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <RouteFinder />;
}
