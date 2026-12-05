import { connectDb } from "@/lib/db/mongoose";
import { loadCustomerDetail } from "@/lib/customers/detail-load";
import { CustomerDetailClient } from "@/components/pos/customer-detail-client";
import { notFound } from "next/navigation";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await connectDb();
  const detail = await loadCustomerDetail(id);
  if (!detail) notFound();

  return (
    <CustomerDetailClient
      customerId={id}
      initial={JSON.parse(JSON.stringify(detail))}
    />
  );
}