import type { Metadata } from "next";
import { WeddingProvider } from "@/lib/client/wedding";
import { WeddingGate } from "@/components/app/WeddingGate";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { manifest: `/w/${id}/manifest.webmanifest`, title: "Wedding" };
}

/** One wedding: data is loaded once (and cached on the phone) for every screen. */
export default async function WeddingLayout({ children, params }: LayoutProps<"/w/[id]">) {
  const { id } = await params;
  return (
    <WeddingProvider id={id}>
      <WeddingGate>{children}</WeddingGate>
    </WeddingProvider>
  );
}
