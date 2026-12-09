import type { CustomPadSizeCode, CustomPadSizeOption } from "@/types/domain";

export const CUSTOM_PAD_SIZES: CustomPadSizeOption[] = [
  {
    code: "26x21",
    label: "Mini 26x21 cm",
    dimensionsCm: "26 × 21 cm · Dày 3mm",
    priceVnd: 75000,
    aspectRatio: "26 / 21",
    subtitle: "Nhỏ gọn mang theo laptop, văn phòng",
  },
  {
    code: "45x40",
    label: "Cỡ Trung 45x40 cm",
    dimensionsCm: "45 × 40 cm · Dày 4mm",
    priceVnd: 129000,
    aspectRatio: "45 / 40",
    subtitle: "Rộng rãi cho thiết kế & gaming FPS",
  },
  {
    code: "80x30",
    label: "Deskmat 80x30 cm",
    dimensionsCm: "80 × 30 cm · Dày 4mm",
    priceVnd: 169000,
    aspectRatio: "80 / 30",
    subtitle: "Trải trọn bàn phím cơ & chuột",
  },
  {
    code: "90x40",
    label: "Gaming Pro XXL 90x40 cm",
    dimensionsCm: "90 × 40 cm · Dày 4.5mm",
    priceVnd: 229000,
    aspectRatio: "90 / 40",
    subtitle: "Full bàn cỡ đại chuẩn eSports",
  },
];

export function getCustomPadSizeOption(
  code: string,
): CustomPadSizeOption | undefined {
  return CUSTOM_PAD_SIZES.find((s) => s.code === (code as CustomPadSizeCode));
}
