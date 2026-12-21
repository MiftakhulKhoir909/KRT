import { redirect } from "next/navigation";

export default async function LegacyCollectionTypeDetailRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/pungutan/${id}`);
}
