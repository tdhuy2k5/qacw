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

export async function listProducts(params?: {
  query?: string;
  category?: string;
  videoOnly?: boolean;
}): Promise<ProductSummary[]> {
  const db = await getDb();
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
  const baseWhereSql = clauses.join(" AND ");
  const selectSql = `
    SELECT id, slug, name, latin_name, category, price_vnd, original_price_vnd,
           weight_label, short_desc, primary_image, has_video, video_title,
           video_url, stock, is_active
    FROM products
  `;

  if (query) {
    const pattern = `%${query.toLowerCase()}%`;
    const exactRows = await db.all<ProductRow>(
      `${selectSql}
       WHERE ${baseWhereSql}
         AND (LOWER(name) LIKE ? OR LOWER(short_desc) LIKE ? OR LOWER(latin_name) LIKE ?)
       ORDER BY created_at ASC`,
      ...args,
      pattern,
      pattern,
      pattern,
    );
    if (exactRows.length > 0) {
      return exactRows.map(mapSummary);
    }

    const tokens = query
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
      .slice(0, 6);

    if (tokens.length > 1) {
      const tokenClauses: string[] = [];
      const tokenScoreTerms: string[] = [];
      const tokenArgs: Array<string | number> = [];
      const scoreArgs: Array<string | number> = [];

      for (const tok of tokens) {
        const tokPattern = `%${tok}%`;
        const matchExpr = "(LOWER(name) LIKE ? OR LOWER(short_desc) LIKE ? OR LOWER(latin_name) LIKE ?)";
        tokenClauses.push(matchExpr);
        tokenArgs.push(tokPattern, tokPattern, tokPattern);
        tokenScoreTerms.push(`(CASE WHEN ${matchExpr} THEN 1 ELSE 0 END)`);
        scoreArgs.push(tokPattern, tokPattern, tokPattern);
      }

      const fallbackRows = await db.all<ProductRow>(
        `${selectSql}
         WHERE ${baseWhereSql} AND (${tokenClauses.join(" OR ")})
         ORDER BY (${tokenScoreTerms.join(" + ")}) DESC, created_at ASC`,
        ...args,
        ...tokenArgs,
        ...scoreArgs,
      );
      return fallbackRows.map(mapSummary);
    }

    return [];
  }

  const sql = `
    ${selectSql}
    WHERE ${baseWhereSql}
    ORDER BY created_at ASC
  `;
  const rows = await db.all<ProductRow>(sql, ...args);
  return rows.map(mapSummary);
}

export async function getProductBySlug(slug: string): Promise<ProductDetailResult> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) {
    throw new ServiceError("VALIDATION_ERROR", "Thiếu mã định danh sản phẩm.", 400);
  }
  const db = await getDb();
  const row = await db.get<ProductRow>(
    "SELECT * FROM products WHERE slug = ? AND is_active = 1",
    cleanSlug,
  );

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
    const relRows = await db.all<ProductRow>(
      `SELECT * FROM products WHERE is_active = 1 AND slug IN (${placeholders})`,
      ...relatedSlugs,
    );
    relatedProducts = relRows.map(mapSummary);
  }

  if (relatedProducts.length === 0) {
    const fallbackRows = await db.all<ProductRow>(
      "SELECT * FROM products WHERE is_active = 1 AND slug != ? LIMIT 3",
      cleanSlug,
    );
    relatedProducts = fallbackRows.map(mapSummary);
  }

  return { product, relatedProducts };
}
