import crypto from "node:crypto";

export const LOCAL_EMBEDDING_DIMS = 256;

function normalizeVietnameseTokens(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hashTokenToBucket(token: string, dims: number): { idx: number; sign: number } {
  const digest = crypto.createHash("sha256").update(token).digest();
  const idx = digest.readUInt16BE(0) % dims;
  const sign = (digest[2] & 1) === 0 ? 1 : -1;
  return { idx, sign };
}

export function buildLocalEmbeddingVector(text: string): number[] {
  const vec = new Array<number>(LOCAL_EMBEDDING_DIMS).fill(0);
  const clean = normalizeVietnameseTokens(text);
  if (!clean) return vec;

  const words = clean.split(" ").filter(Boolean);
  for (const w of words) {
    const { idx, sign } = hashTokenToBucket(`w:${w}`, LOCAL_EMBEDDING_DIMS);
    vec[idx] += sign * 2.0;

    if (w.length >= 3) {
      for (let i = 0; i <= w.length - 3; i++) {
        const gram = w.slice(i, i + 3);
        const g = hashTokenToBucket(`g:${gram}`, LOCAL_EMBEDDING_DIMS);
        vec[g.idx] += g.sign * 1.0;
      }
    }
  }

  // Word bigrams for Vietnamese compound phrases ("cao ngựa", "xương khớp", "sâm ngọc linh")
  for (let i = 0; i < words.length - 1; i++) {
    const bigram = `${words[i]}_${words[i + 1]}`;
    const b = hashTokenToBucket(`b:${bigram}`, LOCAL_EMBEDDING_DIMS);
    vec[b.idx] += b.sign * 2.5;
  }

  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function computeContentHash(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 24);
}
