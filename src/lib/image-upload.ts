const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

/**
 * Compresses a browser-selected image file into a JPEG data URL suitable for DB storage.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDim = 1100,
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WEBP.");
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error("Ảnh gốc vượt quá 10MB. Vui lòng chọn ảnh nhẹ hơn.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể đọc file ảnh này."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    if (dataUrl.length > 750_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
