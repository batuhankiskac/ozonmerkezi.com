// Statik hizmet sayfası verisi. İçerik repoda tutulur (Firestore'da değil);
// sayfalar build anında generateStaticParams ile üretilir.

export type ServiceSection = {
  // Soru biçimli H2 başlığı.
  heading: string;
  paragraphs: string[];
  // Paragraflardan sonra gösterilen madde listesi.
  list?: string[];
};

export type ServiceFaq = {
  question: string;
  answer: string;
};

export type ServicePage = {
  // Kalıcı Türkçe-ASCII adres parçası: /hizmetler/<slug>.
  slug: string;
  // Sayfanın tek H1 başlığı.
  title: string;
  // <title> için kısa başlık; site adı pageMetadata ile eklenir.
  seoTitle: string;
  // Meta açıklama (140-155 karakter).
  description: string;
  // Liste kartı ve menülerde kullanılan kısa ad.
  shortTitle: string;
  // Liste kartı metni.
  cardText: string;
  // H1 altındaki giriş paragrafı.
  lead: string;
  // MedicalTherapy düğümünün adı ve diğer adları.
  therapyName: string;
  alternateNames?: string[];
  sections: ServiceSection[];
  faq: ServiceFaq[];
  // data/services/references.ts içindeki PubMed kimlikleri (metindeki [n] sırası).
  references: string[];
  // İlgili diğer hizmet sayfalarının slug'ları.
  related: string[];
};

export type PubMedReference = {
  pmid: string;
  authors: string;
  title: string;
  journal: string;
  year: string;
  volume?: string;
  issue?: string;
  pages?: string;
};
