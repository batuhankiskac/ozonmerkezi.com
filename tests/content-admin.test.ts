import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  others: vi.fn(async (): Promise<object[]> => []),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
  updateTag: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  set: vi.fn(),
  tx: { get: vi.fn(), update: vi.fn(), delete: vi.fn() },
  getAdminSession: vi.fn(),
  approveArticle: vi.fn(),
  rejectArticle: vi.fn(),
  unscheduleArticle: vi.fn(),
}));

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "SERVER_TS" },
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: mocks.getAdminDb }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  getAdminSession: mocks.getAdminSession,
}));
vi.mock("@/lib/article-approval", () => ({
  approveArticle: mocks.approveArticle,
  rejectArticle: mocks.rejectArticle,
  unscheduleArticle: mocks.unscheduleArticle,
}));
vi.mock("@/lib/uploads", () => ({
  uploadImage: mocks.uploadImage,
  deleteImage: mocks.deleteImage,
}));

import {
  articleCollection,
  serviceCollection,
  videoCollection,
} from "@/lib/content-collections";
import { deleteContent, saveContent } from "@/lib/content-admin";
import {
  approveArticleAction,
  rejectArticleAction,
  unscheduleArticleAction,
} from "@/app/admin/actions";
import { FormError } from "@/lib/validation";

const docRef = { id: "doc-1" };
// doc(id) mevcut belge referansını, doc() ise yeni belge için set() içeren nesneyi döner.
const docFn = (id?: string) => (id ? docRef : { set: mocks.set });
const db = {
  collection: vi.fn(() => ({
    doc: docFn,
    // The documents left in the collection, read before an image is deleted.
    select: () => ({
      get: async () => ({
        docs: (await mocks.others()).map((data: object) => ({ data: () => data })),
      }),
    }),
  })),
  runTransaction: vi.fn(async (work: (tx: typeof mocks.tx) => unknown) =>
    work(mocks.tx),
  ),
};

function form(fields: Record<string, string>, image?: File) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  if (image) data.set("image", image);
  return data;
}

const articleFields = {
  title: "Başlık",
  summary: "Özet",
  content: "İçerik",
  citations: "",
};

function png(name = "foto.png") {
  return new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAdminDb.mockReturnValue(db);
  mocks.set.mockReset();
  mocks.others.mockResolvedValue([]);
  mocks.tx.get.mockResolvedValue({ exists: true, data: () => ({}) });
  mocks.getAdminSession.mockResolvedValue({ uid: "admin" });
  mocks.approveArticle.mockResolvedValue({ publishAt: "2026-03-11T07:00:00.000Z" });
  mocks.rejectArticle.mockResolvedValue(undefined);
  mocks.unscheduleArticle.mockResolvedValue(undefined);
});

describe("saveContent (oluşturma)", () => {
  // Browsers send an empty, nameless file when no image is chosen.
  it("seçilmemiş görseli yüklemeye çalışmaz", async () => {
    const empty = new File([], "", { type: "application/octet-stream" });
    await expect(
      saveContent(articleCollection, null, form(articleFields, empty)),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("görselsiz yeni makaleyi kaydeder, etiketi günceller ve listeye yönlendirir", async () => {
    await expect(
      saveContent(articleCollection, null, form(articleFields)),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");

    expect(db.collection).toHaveBeenCalledWith("articles");
    expect(mocks.set).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Başlık",
        summary: "Özet",
        content: "İçerik",
        imageUrl: null,
        imagePath: null,
        createdAt: "SERVER_TS",
        updatedAt: "SERVER_TS",
      }),
    );
    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.updateTag).toHaveBeenCalledWith("articles");
  });

  it("görselli yeni hizmeti yükler ve kayıtta yükleme bilgisini yazar", async () => {
    mocks.uploadImage.mockResolvedValue({
      imageUrl: "https://img/new",
      imagePath: "services/new.webp",
    });

    await expect(
      saveContent(
        serviceCollection,
        null,
        form({ title: "Hizmet", description: "Açıklama" }, png()),
      ),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/hizmetler");

    expect(mocks.uploadImage).toHaveBeenCalledWith(expect.any(File), "services");
    expect(mocks.set).toHaveBeenCalledWith(
      expect.objectContaining({
        imageUrl: "https://img/new",
        imagePath: "services/new.webp",
      }),
    );
    expect(mocks.updateTag).toHaveBeenCalledWith("services");
  });

  it("alan doğrulaması başarısızsa hata döner ve hiçbir şey yazmaz", async () => {
    const result = await saveContent(
      articleCollection,
      null,
      form({ ...articleFields, title: "" }),
    );

    expect(result.error).toBeTruthy();
    expect(mocks.set).not.toHaveBeenCalled();
    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("geçersiz görsel türünü yüklemeden reddeder", async () => {
    const pdf = new File([new Uint8Array([1])], "belge.pdf", {
      type: "application/pdf",
    });

    const result = await saveContent(
      articleCollection,
      null,
      form(articleFields, pdf),
    );

    expect(result.error).toBeTruthy();
    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("kayıt hatasında yüklenen görseli temizler", async () => {
    mocks.uploadImage.mockResolvedValue({
      imageUrl: "https://img/new",
      imagePath: "articles/new.webp",
    });
    mocks.set.mockRejectedValue(new Error("firestore down"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await saveContent(
      articleCollection,
      null,
      form(articleFields, png()),
    );
    consoleError.mockRestore();

    expect(result).toEqual({ error: "İşlem tamamlanamadı. Lütfen tekrar deneyin." });
    expect(mocks.deleteImage).toHaveBeenCalledWith(
      "https://img/new",
      "articles/new.webp",
    );
    expect(mocks.updateTag).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

describe("saveContent (güncelleme)", () => {
  it("var olmayan belge için Türkçe 'bulunamadı' hatası döner", async () => {
    mocks.tx.get.mockResolvedValue({ exists: false });

    const result = await saveContent(
      videoCollection,
      "missing",
      form({ title: "Video", url: "https://youtu.be/dQw4w9WgXcQ" }),
    );

    expect(result).toEqual({ error: "Video bulunamadı." });
    expect(mocks.tx.update).not.toHaveBeenCalled();
    expect(mocks.updateTag).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("bulunamadı durumunda yüklenen yeni görseli siler", async () => {
    mocks.tx.get.mockResolvedValue({ exists: false });
    mocks.uploadImage.mockResolvedValue({
      imageUrl: "https://img/orphan",
      imagePath: "articles/orphan.webp",
    });

    const result = await saveContent(
      articleCollection,
      "missing",
      form(articleFields, png()),
    );

    expect(result).toEqual({ error: "Makale bulunamadı." });
    expect(mocks.deleteImage).toHaveBeenCalledWith(
      "https://img/orphan",
      "articles/orphan.webp",
    );
  });

  it("yeni görsel seçilince eski görseli siler ve güncellenen alanları yazar", async () => {
    mocks.tx.get.mockResolvedValue({
      exists: true,
      data: () => ({
        imageUrl: "https://img/old",
        imagePath: "articles/old.webp",
      }),
    });
    mocks.uploadImage.mockResolvedValue({
      imageUrl: "https://img/new",
      imagePath: "articles/new.webp",
    });

    await expect(
      saveContent(articleCollection, "doc-1", form(articleFields, png())),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");

    expect(mocks.tx.update).toHaveBeenCalledWith(
      docRef,
      expect.objectContaining({
        title: "Başlık",
        imageUrl: "https://img/new",
        imagePath: "articles/new.webp",
        updatedAt: "SERVER_TS",
      }),
    );
    expect(mocks.deleteImage).toHaveBeenCalledTimes(1);
    expect(mocks.deleteImage).toHaveBeenCalledWith(
      "https://img/old",
      "articles/old.webp",
    );
    expect(mocks.updateTag).toHaveBeenCalledWith("articles");
  });

  it("yeni görsel yoksa mevcut görseli korur ve hiçbir görseli silmez", async () => {
    mocks.tx.get.mockResolvedValue({
      exists: true,
      data: () => ({
        imageUrl: "https://img/keep",
        imagePath: "articles/keep.webp",
      }),
    });

    await expect(
      saveContent(articleCollection, "doc-1", form(articleFields)),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");

    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.tx.update).toHaveBeenCalledWith(
      docRef,
      expect.objectContaining({
        imageUrl: "https://img/keep",
        imagePath: "articles/keep.webp",
      }),
    );
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });

  it("geçersiz belge kimliğini reddeder", async () => {
    const result = await saveContent(
      articleCollection,
      "../etc",
      form(articleFields),
    );

    expect(result.error).toBeTruthy();
    expect(mocks.tx.update).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

// BH-41: a revised article can reuse the cover of the rejected one.
describe("images shared by two documents", () => {
  const url = (token: string) =>
    `https://firebasestorage.googleapis.com/v0/b/b/o/articles%2Fa.webp?alt=media&token=${token}`;
  const remove = async () => {
    mocks.tx.get.mockResolvedValue({ exists: true, data: () => ({ imageUrl: url("1") }) });
    return deleteContent(serviceCollection, "doc-1");
  };

  it.each([
    ["the same address", { imageUrl: url("1") }],
    ["another token", { imageUrl: url("2") }],
    ["the legacy field", { image: url("1") }],
    ["the stored path", { imageUrl: "https://img/x", imagePath: "articles/a.webp" }],
  ])("keeps a file that another document uses by %s", async (_name, other) => {
    mocks.others.mockResolvedValue([{ title: "no image" }, other]);
    expect(await remove()).toEqual({});
    expect(mocks.tx.delete).toHaveBeenCalled();
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });

  it("keeps a replaced cover that another article uses", async () => {
    mocks.tx.get.mockResolvedValue({ exists: true, data: () => ({ imageUrl: url("1") }) });
    mocks.uploadImage.mockResolvedValue({ imageUrl: url("n"), imagePath: "articles/n.webp" });
    mocks.others.mockResolvedValue([{ imageUrl: url("1") }]);
    await expect(
      saveContent(articleCollection, "doc-1", form(articleFields, png())),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });

  it("deletes a file nobody else uses", async () => {
    mocks.others.mockResolvedValue([{ imageUrl: url("1").replace("a.webp", "b.webp") }]);
    await remove();
    expect(mocks.deleteImage).toHaveBeenCalledWith(url("1"), null);
  });

  it("keeps the file when the other documents cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    mocks.others.mockRejectedValue(new Error("unavailable"));
    expect(await remove()).toEqual({});
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });
});

describe("deleteContent", () => {
  it("belgeyi siler, etiketi günceller ve eski görseli temizler", async () => {
    mocks.tx.get.mockResolvedValue({
      exists: true,
      data: () => ({
        imageUrl: "https://img/old",
        imagePath: "videos/old.webp",
      }),
    });

    const result = await deleteContent(videoCollection, "doc-1");

    expect(result).toEqual({});
    expect(mocks.tx.delete).toHaveBeenCalledWith(docRef);
    expect(mocks.updateTag).toHaveBeenCalledWith("videos");
    expect(mocks.deleteImage).toHaveBeenCalledWith(
      "https://img/old",
      "videos/old.webp",
    );
  });

  it("belge yoksa görsel silmeden boş sonuç döner", async () => {
    mocks.tx.get.mockResolvedValue({ exists: false });

    const result = await deleteContent(serviceCollection, "doc-1");

    expect(result).toEqual({});
    expect(mocks.tx.delete).not.toHaveBeenCalled();
    expect(mocks.deleteImage).not.toHaveBeenCalled();
  });

  it("veritabanı yapılandırması yoksa Türkçe hata döner", async () => {
    mocks.getAdminDb.mockReturnValue(null);

    const result = await deleteContent(articleCollection, "doc-1");

    expect(result).toEqual({
      error: "Firebase Admin veritabanı yapılandırması eksik.",
    });
    expect(mocks.updateTag).not.toHaveBeenCalled();
  });
});

describe("saveContent makale düzenleme onay alanlarına dokunmaz (AC13)", () => {
  const approvalKeys = ["status", "publishAt", "approvedAt", "reviewNote"];

  it("güncelleme payload'ı status/publishAt/approvedAt/reviewNote içermez", async () => {
    mocks.tx.get.mockResolvedValue({
      exists: true,
      data: () => ({
        status: "pending",
        publishAt: "2026-03-11T07:00:00.000Z",
        approvedAt: "2026-03-10T00:00:00.000Z",
        reviewNote: "not",
      }),
    });

    await expect(
      saveContent(
        articleCollection,
        "doc-1",
        form({
          ...articleFields,
          status: "scheduled",
          publishAt: "2020-01-01T00:00:00.000Z",
          approvedAt: "2020-01-01T00:00:00.000Z",
          reviewNote: "enjekte",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");

    expect(mocks.tx.update).toHaveBeenCalledTimes(1);
    const payload = mocks.tx.update.mock.calls[0][1] as Record<string, unknown>;
    for (const key of approvalKeys) expect(Object.keys(payload)).not.toContain(key);
  });

  it("yeni makale oluşturma da onay alanlarını yazmaz", async () => {
    await expect(
      saveContent(articleCollection, null, form({ ...articleFields, status: "scheduled" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");

    const payload = mocks.set.mock.calls[0][0] as Record<string, unknown>;
    for (const key of approvalKeys) expect(Object.keys(payload)).not.toContain(key);
  });
});

describe("onay sunucu eylemleri (AC12)", () => {
  const idForm = (id: string, extra: Record<string, string> = {}) => form({ id, ...extra });
  const actions = [
    ["approveArticleAction", approveArticleAction, mocks.approveArticle],
    ["rejectArticleAction", rejectArticleAction, mocks.rejectArticle],
    ["unscheduleArticleAction", unscheduleArticleAction, mocks.unscheduleArticle],
  ] as const;

  describe.each(actions)("%s", (_name, action, lib) => {
    it("önce oturum doğrulanır; yetkisiz ise hiçbir şey yapılmaz", async () => {
      mocks.getAdminSession.mockResolvedValue(null);

      const result = await action({}, idForm("doc-1"));

      expect(result.error).toContain("Oturumunuz sona erdi");

      expect(mocks.getAdminSession).toHaveBeenCalled();
      expect(lib).not.toHaveBeenCalled();
      expect(mocks.getAdminDb).not.toHaveBeenCalled();
      expect(mocks.updateTag).not.toHaveBeenCalled();
    });

    it("oturum kontrolü, kütüphane fonksiyonundan önce çağrılır", async () => {
      await action({}, idForm("doc-1"));

      expect(mocks.getAdminSession.mock.invocationCallOrder[0]).toBeLessThan(
        lib.mock.invocationCallOrder[0],
      );
    });

    it("geçersiz kimliği reddeder, kütüphaneyi çağırmaz", async () => {
      const result = await action({}, idForm("../etc"));

      expect(result.error).toBeTruthy();
      expect(result.success).toBeUndefined();
      expect(lib).not.toHaveBeenCalled();
      expect(mocks.updateTag).not.toHaveBeenCalled();
    });

    it("kimlik alanı yoksa hata döner", async () => {
      const result = await action({}, form({}));

      expect(result.error).toBeTruthy();
      expect(lib).not.toHaveBeenCalled();
    });

    it("başarıda 'articles' etiketini günceller ve success mesajı döner", async () => {
      const result = await action({}, idForm("doc-1"));

      expect(lib).toHaveBeenCalledTimes(1);
      expect(lib.mock.calls[0][0]).toBe("doc-1");
      expect(mocks.updateTag).toHaveBeenCalledWith("articles");
      expect(result.error).toBeUndefined();
      expect(typeof result.success).toBe("string");
      expect(result.success).not.toBe("");
    });

    it("FormError mesajını Türkçe hata olarak döner ve etiketi güncellemez", async () => {
      lib.mockRejectedValue(new FormError("Bu makale artık onay bekleyen durumda değil"));

      const result = await action({}, idForm("doc-1"));

      expect(result).toEqual({ error: "Bu makale artık onay bekleyen durumda değil" });
      expect(mocks.updateTag).not.toHaveBeenCalled();
    });

    it("beklenmeyen hatada genel mesaj döner, ayrıntı sızdırmaz", async () => {
      lib.mockRejectedValue(new Error("firestore secret detail"));
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await action({}, idForm("doc-1"));
      consoleError.mockRestore();

      expect(result).toEqual({ error: "İşlem tamamlanamadı. Lütfen tekrar deneyin." });
      expect(mocks.updateTag).not.toHaveBeenCalled();
    });
  });

  it("approveArticleAction başarı mesajı onaylandığını belirtir", async () => {
    const result = await approveArticleAction({}, idForm("doc-1"));
    expect(result.success).toMatch(/Makale onaylandı/);
  });

  it("rejectArticleAction 'note' alanını kütüphaneye iletir", async () => {
    await rejectArticleAction({}, idForm("doc-1", { note: "Kaynakça eksik" }));

    expect(mocks.rejectArticle).toHaveBeenCalledWith("doc-1", expect.stringContaining("Kaynakça eksik"));
  });

  it("rejectArticleAction not olmadan da çalışır", async () => {
    const result = await rejectArticleAction({}, idForm("doc-1"));

    expect(result.error).toBeUndefined();
    expect(mocks.rejectArticle).toHaveBeenCalledWith("doc-1", expect.any(String));
  });
});

describe("saveContent kalıcı makale slug'ı (SEO)", () => {
  it("yeni makalede başlıktan slug yazar", async () => {
    await expect(
      saveContent(articleCollection, null, form({ ...articleFields, title: "Şeker Hastalığı Nedir?" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");
    expect(mocks.set.mock.calls[0][0]).toMatchObject({ slug: "seker-hastaligi-nedir" });
  });

  it("slug'sız makale düzenlenince ÖNCEKİ başlığın slug'ı dondurulur", async () => {
    mocks.tx.get.mockResolvedValue({
      exists: true,
      data: () => ({ title: "Eski Başlık" }),
    });
    await expect(
      saveContent(articleCollection, "doc-1", form({ ...articleFields, title: "Yeni Başlık" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");
    expect(mocks.tx.update.mock.calls[0][1]).toMatchObject({
      title: "Yeni Başlık",
      slug: "eski-baslik",
    });
  });

  it("geçerli slug'ı olan makalede slug'a dokunmaz", async () => {
    mocks.tx.get.mockResolvedValue({
      exists: true,
      data: () => ({ title: "Eski", slug: "kayitli-slug" }),
    });
    await expect(
      saveContent(articleCollection, "doc-1", form({ ...articleFields, title: "Yeni" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/makaleler");
    expect(Object.keys(mocks.tx.update.mock.calls[0][1])).not.toContain("slug");
  });

  it("hizmet koleksiyonunda slug yazılmaz", async () => {
    await expect(
      saveContent(serviceCollection, null, form({ title: "Hizmet", description: "Açıklama" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/hizmetler");
    expect(Object.keys(mocks.set.mock.calls[0][0])).not.toContain("slug");
  });
});
