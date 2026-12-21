import { AdminForm } from "@/components/admin/AdminForm";
import VideoFields from "@/components/admin/VideoFields";
import { requireAdmin } from "@/lib/auth";
import { createVideo } from "../../actions";

export default async function AddVideoPage() {
  await requireAdmin();
  return (
    <AdminForm
      title="Yeni Video Ekle"
      action={createVideo}
      submitLabel="Kaydet"
    >
      <VideoFields />
    </AdminForm>
  );
}
