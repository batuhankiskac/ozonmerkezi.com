import { AdminForm } from "@/components/admin/AdminForm";
import ServiceFields from "@/components/admin/ServiceFields";
import { requireAdmin } from "@/lib/auth";
import { createService } from "../../actions";

export default async function AddServicePage() {
  await requireAdmin();
  return (
    <AdminForm
      title="Yeni Hizmet Ekle"
      action={createService}
      submitLabel="Kaydet"
    >
      <ServiceFields />
    </AdminForm>
  );
}
