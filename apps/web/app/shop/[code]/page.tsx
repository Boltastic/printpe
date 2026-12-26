import Customer from "./customer";
export default async function Shop({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return <Customer code={(await params).code} />;
}
