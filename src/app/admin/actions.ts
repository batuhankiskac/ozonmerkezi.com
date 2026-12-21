"use server";

import { updateTag } from "next/cache";
import { getAdminSession } from "@/lib/auth";
import {
  approveArticle,
  rejectArticle,
  unscheduleArticle,
} from "@/lib/article-approval";
import { formatDateTime } from "@/lib/format";
import { assertDocumentId, FormError } from "@/lib/validation";
import {
  deleteContent,
  saveContent,
  type FormState,
} from "@/lib/content-admin";
import {
  articleCollection,
  serviceCollection,
  videoCollection,
} from "@/lib/content-collections";

export type { FormState };

// The open form must survive an expired session, so actions answer with a
// message instead of redirecting to the login page.
async function sessionError(): Promise<FormState | null> {
  if (await getAdminSession()) return null;
  return {
    error:
      "Oturumunuz sona erdi. Yazdıklarınız duruyor: başka bir sekmede yeniden giriş yapın, sonra bu sayfada tekrar deneyin.",
  };
}

export async function createService(_state: FormState, formData: FormData) {
  const denied = await sessionError();
  if (denied) return denied;
  return saveContent(serviceCollection, null, formData);
}

export async function updateService(id: string, _state: FormState, formData: FormData) {
  const denied = await sessionError();
  if (denied) return denied;
  return saveContent(serviceCollection, id, formData);
}

export async function deleteService(id: string): Promise<FormState> {
  const denied = await sessionError();
  if (denied) return denied;
  return deleteContent(serviceCollection, id);
}

export async function createArticle(_state: FormState, formData: FormData) {
  const denied = await sessionError();
  if (denied) return denied;
  return saveContent(articleCollection, null, formData);
}

export async function updateArticle(id: string, _state: FormState, formData: FormData) {
  const denied = await sessionError();
  if (denied) return denied;
  return saveContent(articleCollection, id, formData);
}

export async function deleteArticle(id: string): Promise<FormState> {
  const denied = await sessionError();
  if (denied) return denied;
  return deleteContent(articleCollection, id);
}

export async function createVideo(_state: FormState, formData: FormData) {
  const denied = await sessionError();
  if (denied) return denied;
  return saveContent(videoCollection, null, formData);
}

export async function deleteVideo(id: string): Promise<FormState> {
  const denied = await sessionError();
  if (denied) return denied;
  return deleteContent(videoCollection, id);
}

export type ApprovalState = FormState & { success?: string };

function approvalError(error: unknown): ApprovalState {
  if (error instanceof FormError) return { error: error.message };
  console.error("Admin işlemi başarısız:", error);
  return { error: "İşlem tamamlanamadı. Lütfen tekrar deneyin." };
}

function formId(formData: FormData): string {
  return assertDocumentId(formData.get("id"));
}

export async function approveArticleAction(
  _state: ApprovalState,
  formData: FormData,
): Promise<ApprovalState> {
  const denied = await sessionError();
  if (denied) return denied;
  try {
    const { publishAt } = await approveArticle(formId(formData));
    updateTag("articles");
    return {
      success: `Makale onaylandı, yayın tarihi: ${formatDateTime(publishAt)}`,
    };
  } catch (error) {
    return approvalError(error);
  }
}

export async function rejectArticleAction(
  _state: ApprovalState,
  formData: FormData,
): Promise<ApprovalState> {
  const denied = await sessionError();
  if (denied) return denied;
  try {
    const note = formData.get("note");
    await rejectArticle(formId(formData), typeof note === "string" ? note : "");
    updateTag("articles");
    return { success: "Makale reddedildi." };
  } catch (error) {
    return approvalError(error);
  }
}

export async function unscheduleArticleAction(
  _state: ApprovalState,
  formData: FormData,
): Promise<ApprovalState> {
  const denied = await sessionError();
  if (denied) return denied;
  try {
    await unscheduleArticle(formId(formData));
    updateTag("articles");
    return { success: "Makale onay bekleyenlere geri alındı." };
  } catch (error) {
    return approvalError(error);
  }
}
