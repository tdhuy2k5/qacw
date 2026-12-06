import { getDb } from "@/db/database";
import { ServiceError } from "@/lib/errors";
import { computeContentHash, cosineSimilarity } from "@/lib/local-embedding";
import type { ProductCategory, ProductSummary, RagIndexStatus } from "@/types/domain";

interface ProductTextRow {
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
  specs_json: string;
  details_json: string;
  faqs_json: string;
  has_video: number;
  video_title: string | null;
  video_url: string | null;
  stock: number;
  is_active: number;
}

export interface RetrievedProduct {
  product: ProductSummary;
  chunkText: string;
  score: number;
  provider: "gemini";
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function getGeminiChatModel(): string {
  const model = process.env.GEMINI_CHAT_MODEL?.trim();
  if (!model) {
    throw new ServiceError(
      "GEMINI_MODEL_MISSING",
      "Chưa cấu hình GEMINI_CHAT_MODEL trong .env.local.",
      503,
    );
  }
  return model;
}

export function getGeminiEmbeddingModel(): string {
  const model = process.env.GEMINI_EMBEDDING_MODEL?.trim();
  if (!model) {
    throw new ServiceError(
      "GEMINI_MODEL_MISSING",
      "Chưa cấu hình GEMINI_EMBEDDING_MODEL trong .env.local.",
      503,
    );
  }
  return model;
}

function requireGeminiApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ServiceError(
      "GEMINI_NOT_CONFIGURED",
      "Chưa cấu hình GEMINI_API_KEY trong .env.local.",
      503,
    );
  }
  return apiKey;
}

function parseJsonText(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return "";
    return parsed
      .map((item) => Object.values(item).filter((v) => typeof v === "string").join(": "))
      .join(" | ");
  } catch {
    return "";
  }
}

export function buildProductChunkText(p: ProductTextRow): string {
  const specs = parseJsonText(p.specs_json);
  const details = parseJsonText(p.details_json);
  const faqs = parseJsonText(p.faqs_json);
  return [
    `Sản phẩm: ${p.name} (${p.latin_name})`,
    `Slug: /san-pham/${p.slug} | Danh mục: ${p.category} | Quy cách: ${p.weight_label} | Giá: ${p.price_vnd} VND | Tồn kho: ${p.stock}`,
    `Mô tả: ${p.short_desc}`,
    specs ? `Thông số & thuộc tính: ${specs}` : "",
    details ? `Thông tin chi tiết: ${details}` : "",
    faqs ? `Hỏi đáp: ${faqs}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

async function callGeminiEmbedApi(
  text: string,
): Promise<{ vector: number[]; modelName: string }> {
  const apiKey = requireGeminiApiKey();
  const model = getGeminiEmbeddingModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:embedContent?key=${encodeURIComponent(apiKey)}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: `models/${model}`,
        content: { parts: [{ text }] },
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    throw new ServiceError(
      "GEMINI_EMBED_NETWORK_ERROR",
      `Không kết nối được Gemini Embedding API (${model}): ${msg}`,
      502,
    );
  }

  const rawBody = await res.text();
  if (!res.ok) {
    let apiErrMsg = rawBody;
    try {
      const parsed = JSON.parse(rawBody) as { error?: { message?: string } };
      if (parsed.error?.message) apiErrMsg = parsed.error.message;
    } catch {
      // keep raw text
    }
    throw new ServiceError(
      "GEMINI_EMBED_API_ERROR",
      `Gemini Embedding API lỗi HTTP ${res.status} (${model}): ${apiErrMsg}`,
      res.status >= 400 && res.status < 600 ? res.status : 502,
    );
  }

  const data = JSON.parse(rawBody) as {
    embedding?: { values?: number[] };
  };
  const values = data.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new ServiceError(
      "GEMINI_EMBED_EMPTY",
      `Gemini Embedding API (${model}) không trả về vector hợp lệ.`,
      502,
    );
  }

  return { vector: values, modelName: model };
}

export async function syncProductEmbedding(productId: string): Promise<{
  action: "upserted" | "deleted" | "skipped";
  modelName?: string;
}> {
  const db = await getDb();
  const prod = await db.get<ProductTextRow>(
    `SELECT id, slug, name, latin_name, category, price_vnd, original_price_vnd,
            weight_label, short_desc, primary_image, specs_json, details_json,
            faqs_json, has_video, video_title, video_url, stock, is_active
     FROM products WHERE id = ?`,
    productId,
  );

  if (!prod || prod.is_active !== 1) {
    const del = await db.run(
      "DELETE FROM product_embeddings WHERE product_id = ?",
      productId,
    );
    return { action: del.changes > 0 ? "deleted" : "skipped" };
  }

  const chunkText = buildProductChunkText(prod);
  const contentHash = computeContentHash(chunkText);
  const targetModel = getGeminiEmbeddingModel();
  const existing = await db.get<{
    id: string;
    content_hash: string;
    provider: string;
    model_name: string;
  }>(
    "SELECT id, content_hash, provider, model_name FROM product_embeddings WHERE product_id = ?",
    productId,
  );

  if (
    existing &&
    existing.content_hash === contentHash &&
    existing.provider === "gemini" &&
    existing.model_name === targetModel
  ) {
    return { action: "skipped", modelName: existing.model_name };
  }

  const { vector, modelName } = await callGeminiEmbedApi(chunkText);
  const now = new Date().toISOString();

  if (existing) {
    await db.run(
      `UPDATE product_embeddings
       SET content_hash = ?, chunk_text = ?, embedding_json = ?, provider = 'gemini',
           model_name = ?, dimensions = ?, updated_at = ?
       WHERE product_id = ?`,
      contentHash,
      chunkText,
      JSON.stringify(vector),
      modelName,
      vector.length,
      now,
      productId,
    );
  } else {
    await db.run(
      `INSERT INTO product_embeddings (
        id, product_id, content_hash, chunk_text, embedding_json,
        provider, model_name, dimensions, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'gemini', ?, ?, ?)`,
      `emb-${productId}`,
      productId,
      contentHash,
      chunkText,
      JSON.stringify(vector),
      modelName,
      vector.length,
      now,
    );
  }

  return { action: "upserted", modelName };
}

export async function removeProductEmbedding(productId: string): Promise<number> {
  const db = await getDb();
  const res = await db.run(
    "DELETE FROM product_embeddings WHERE product_id = ?",
    productId,
  );
  return Number(res.changes ?? 0);
}

export async function getRagIndexStatus(): Promise<RagIndexStatus> {
  const db = await getDb();
  const activeRow = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM products WHERE is_active = 1",
  );
  const embRow = await db.get<{
    totalEmbeddings: number;
    geminiEmbeddings: number | null;
    localEmbeddings: number | null;
    lastSyncedAt: string | null;
  }>(
    `SELECT
      COUNT(*) as totalEmbeddings,
      SUM(CASE WHEN provider = 'gemini' THEN 1 ELSE 0 END) as geminiEmbeddings,
      SUM(CASE WHEN provider = 'local-ngram' THEN 1 ELSE 0 END) as localEmbeddings,
      MAX(updated_at) as lastSyncedAt
    FROM product_embeddings`,
  );

  return {
    geminiConfigured: isGeminiConfigured(),
    chatModel: process.env.GEMINI_CHAT_MODEL?.trim() || "(chưa cấu hình)",
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL?.trim() || "(chưa cấu hình)",
    totalActiveProducts: activeRow?.cnt ?? 0,
    totalEmbeddings: embRow?.totalEmbeddings ?? 0,
    geminiEmbeddings: embRow?.geminiEmbeddings ?? 0,
    localEmbeddings: embRow?.localEmbeddings ?? 0,
    lastSyncedAt: embRow?.lastSyncedAt ?? null,
  };
}

export async function syncAllProductEmbeddings(): Promise<{
  status: RagIndexStatus;
  upserted: number;
  deletedStale: number;
}> {
  requireGeminiApiKey();
  getGeminiEmbeddingModel();

  const db = await getDb();
  // Purge any old non-gemini or orphaned embeddings
  const delRes = await db.run(
    `DELETE FROM product_embeddings
     WHERE provider != 'gemini'
        OR product_id NOT IN (SELECT id FROM products WHERE is_active = 1)`,
  );

  const activeIds = await db.all<{ id: string }>(
    "SELECT id FROM products WHERE is_active = 1",
  );

  let upserted = 0;
  for (const row of activeIds) {
    const res = await syncProductEmbedding(row.id);
    if (res.action === "upserted") upserted += 1;
  }

  return {
    status: await getRagIndexStatus(),
    upserted,
    deletedStale: Number(delRes.changes ?? 0),
  };
}

export async function retrieveRelevantProducts(
  query: string,
  topK = 3,
): Promise<{
  results: RetrievedProduct[];
  ragMode: "gemini-rag";
}> {
  requireGeminiApiKey();
  const targetModel = getGeminiEmbeddingModel();

  const db = await getDb();
  const embeddingSql = `SELECT p.id, p.slug, p.name, p.latin_name, p.category, p.price_vnd,
            p.original_price_vnd, p.weight_label, p.short_desc, p.primary_image,
            p.has_video, p.video_title, p.video_url, p.stock, p.is_active,
            e.chunk_text, e.embedding_json, e.model_name
     FROM products p
     JOIN product_embeddings e ON e.product_id = p.id
     WHERE p.is_active = 1 AND e.provider = 'gemini' AND e.model_name = ?`;

  type EmbeddingJoinedRow = ProductTextRow & {
    chunk_text: string;
    embedding_json: string;
    model_name: string;
  };

  let [rows, activeRow] = await Promise.all([
    db.all<EmbeddingJoinedRow>(embeddingSql, targetModel),
    db.get<{ cnt: number }>("SELECT COUNT(*) as cnt FROM products WHERE is_active = 1"),
  ]);

  if (rows.length === 0 || rows.length < Number(activeRow?.cnt ?? 0)) {
    await syncAllProductEmbeddings();
    rows = await db.all<EmbeddingJoinedRow>(embeddingSql, targetModel);
  }

  if (rows.length === 0) {
    throw new ServiceError(
      "RAG_INDEX_EMPTY",
      "Không có dữ liệu embedding Gemini nào trong product_embeddings.",
      503,
    );
  }

  const { vector: queryVec } = await callGeminiEmbedApi(query);

  const scored: RetrievedProduct[] = rows.map((row) => {
    const vec = JSON.parse(row.embedding_json) as number[];
    const score = Number(cosineSimilarity(queryVec, vec).toFixed(4));
    return {
      product: {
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
      },
      chunkText: row.chunk_text,
      score,
      provider: "gemini",
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return {
    results: scored.slice(0, topK),
    ragMode: "gemini-rag",
  };
}
