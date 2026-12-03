import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ADHKAR_CATEGORIES, type AdhkarCategory } from "@/lib/adhkar/types";
import { getAdhkarByCategory, getCategoryMeta } from "@/lib/adhkar/data";
import { AdhkarCategoryClient } from "@/components/adhkar/AdhkarCategoryClient";

type Props = {
  params: Promise<{ category: string }>;
};

export function generateStaticParams() {
  return ADHKAR_CATEGORIES.map((cat) => ({ category: cat.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const meta = getCategoryMeta(category as AdhkarCategory);
  if (!meta) {
    return { title: "Adhkar Category Not Found" };
  }
  return {
    title: `${meta.title} — Authentic Adhkar & Duas`,
    description: meta.description,
    alternates: {
      canonical: `/adhkar/${meta.slug}`,
    },
  };
}

export default async function AdhkarCategoryPage({ params }: Props) {
  const { category } = await params;
  const meta = getCategoryMeta(category as AdhkarCategory);
  if (!meta) notFound();

  const allItems = getAdhkarByCategory(meta.slug);
  return <AdhkarCategoryClient categorySlug={meta.slug} allItems={allItems} />;
}
