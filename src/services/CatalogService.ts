import { getDb } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import type {
  ProductCategory,
  ProductDetail,
  ProductDetailResult,
  ProductDetailSection,
  ProductFaq,
  ProductSpec,
  ProductSummary,
} from "@/types/domain";

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  latin_name: string;
  category: ProductCategory;
  price_vnd: number;
  original_price_vnd: number | null;
  weight_label: string;
  short_desc: string;
  primary_image: string;
  gallery_json: string;
  specs_json: string;
  details_json: string;
  faqs_json: string;
  related_slugs_json: string;
  has_video: number;
  video_title: string | null;
  video_url: string | null;
  stock: number;
  is_active: number;
}

function mapSummary(row: ProductRow): ProductSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    latinName: row.latin_name,
    category: row.category,
    priceVnd: row.price_vnd,
    originalPriceVnd: row.original_price_vnd,
    weightLabel: row.weight_label,
    shortDesc: row.short_desc,
    primaryImage: row.primary_image,
    hasVideo: row.has_video === 1,
    videoTitle: row.video_title,
    videoUrl: row.video_url,
    stock: row.stock,
    isActive: row.is_active === 1,
  };
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function listProducts(params?: {
  query?: string;
  category?: string;
  videoOnly?: boolean;
}): ProductSummary[] {
  const db = getDb();
  const clauses: string[] = ["is_active = 1"];
  const args: Array<string | number> = [];

  const category = params?.category?.trim();
  if (category && category !== "all" && category !== "Tất Cả") {
    clauses.push("category = ?");
    args.push(category);
  }

  if (params?.videoOnly) {
    clauses.push("has_video = 1");
  }

  const query = params?.query?.trim();
  if (query) {
    clauses.push("(LOWER(name) LIKE ? OR LOWER(short_desc) LIKE ? OR LOWER(latin_name) LIKE ?)");
    const pattern = `%${query.toLowerCase()}%`;
    args.push(pattern, pattern, pattern);
  }

  const sql = `
    SELECT id, slug, name, latin_name, category, price_vnd, original_price_vnd,
           weight_label, short_desc, primary_image, has_video, video_title,
           video_url, stock, is_active
    FROM products
    WHERE ${clauses.join(" AND ")}
    ORDER BY created_at ASC
  `;
  const rows = db.prepare(sql).all(...args) as unknown as ProductRow[];
  return rows.map(mapSummary);
}

export function getProductBySlug(slug: string): ProductDetailResult {
  const cleanSlug = slug.trim();
  if (!cleanSlug) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã định danh sản phẩm.", 400);
  }
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM products WHERE slug = ? AND is_active = 1")
    .get(cleanSlug) as unknown as ProductRow | undefined;

  if (!row) {
    throw new ServiceError("PRODUCT_NOT_FOUND", "Không tìm thấy sản phẩm yêu cầu.", 404);
  }

  const relatedSlugs = safeParseJson<string[]>(row.related_slugs_json, []);
  const product: ProductDetail = {
    ...mapSummary(row),
    galleryImages: safeParseJson<string[]>(row.gallery_json, [row.primary_image]),
    specs: safeParseJson<ProductSpec[]>(row.specs_json, []),
    details: safeParseJson<ProductDetailSection[]>(row.details_json, []),
    faqs: safeParseJson<ProductFaq[]>(row.faqs_json, []),
    relatedSlugs,
  };

  let relatedProducts: ProductSummary[] = [];
  if (relatedSlugs.length > 0) {
    const placeholders = relatedSlugs.map(() => "?").join(", ");
    const relRows = db
      .prepare(
        `SELECT * FROM products WHERE is_active = 1 AND slug IN (${placeholders})`,
      )
      .all(...relatedSlugs) as unknown as ProductRow[];
    relatedProducts = relRows.map(mapSummary);
  }

  if (relatedProducts.length === 0) {
    const fallbackRows = db
      .prepare(
        "SELECT * FROM products WHERE is_active = 1 AND slug != ? LIMIT 3",
      )
      .all(cleanSlug) as unknown as ProductRow[];
    relatedProducts = fallbackRows.map(mapSummary);
  }

  return { product, relatedProducts };
}
