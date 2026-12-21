import {
  unstable_isUnrecognizedActionError,
  unstable_rethrow,
} from "next/navigation";
import type { FormState } from "@/app/admin/actions";

const NO_RESPONSE_MESSAGE =
  "Sunucudan yanıt alınamadı. Yazdıklarınız duruyor. Bağlantınızı kontrol edin; yeniden denemeden önce işlemin tamamlanıp tamamlanmadığına başka bir sekmede bakın.";
const NEW_VERSION_MESSAGE =
  "Site güncellendiği için işlem yapılamadı. Yazdıklarınızı kopyalayın, sayfayı yenileyip yeniden deneyin.";

// A dropped connection rejects the action call. Unhandled, that replaces the
// page with the error screen and discards everything typed into the form.
// Redirects after a successful save are rejections too and must pass through.
export async function safeAction<T extends FormState>(
  call: () => Promise<T>,
): Promise<T | FormState> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Admin işlemi başarısız:", error);
    return {
      error: unstable_isUnrecognizedActionError(error)
        ? NEW_VERSION_MESSAGE
        : NO_RESPONSE_MESSAGE,
    };
  }
}
