import type { Metadata } from "next";
import SalonRedirectClient from "./SalonRedirectClient";

export const metadata: Metadata = {
  title: "Open Salon in HairX App",
  description: "View services, ratings, and book your appointment in the HairX mobile app.",
};

export default async function SalonDeepLinkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SalonRedirectClient salonId={id} />;
}
