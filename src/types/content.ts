export interface ContentBase {
  id: string;
  title: string;
  imageUrl: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type ArticleStatus = "pending" | "scheduled" | "rejected";

export interface Article extends ContentBase {
  summary: string;
  content: string;
  citations: string[];
  // Approval-flow fields (all optional; legacy docs have none of them).
  status?: ArticleStatus | "invalid" | null;
  publishAt?: string | null;
  slug?: string | null;
  seoTitle?: string | null;
  metaDescription?: string | null;
  keywords?: string[];
  source?: string | null;
  reviewNote?: string | null;
  revisionOf?: string | null;
  revisedAs?: string | null;
  approvedAt?: string | null;
}

export type ArticleSummary = Omit<Article, "content" | "citations">;

export interface Service extends ContentBase {
  description: string;
}

export interface Video extends ContentBase {
  youtubeId: string;
}
