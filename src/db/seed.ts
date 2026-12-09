import type { AppDb } from "@/db/database";
import { hashPassword } from "@/lib/password";
import type { ProductCategory } from "@/types/domain";

interface SeedProduct {
  id: string;
  slug: string;
  name: string;
  latinName: string;
  category: ProductCategory;
  priceVnd: number;
  originalPriceVnd: number | null;
  weightLabel: string;
  shortDesc: string;
  primaryImage: string;
  galleryImages: string[];
  specs: Array<{ label: string; value: string }>;
  details: Array<{ title: string; content: string; defaultOpen?: boolean }>;
  faqs: Array<{ question: string; answer: string; defaultOpen?: boolean }>;
  relatedSlugs: string[];
  hasVideo: number;
  videoTitle: string | null;
  videoUrl: string | null;
  stock: number;
}

const IMG_MEO = "/images/products/pad-meo-den.jpg";
const IMG_HO = "/images/products/pad-ho-cam.jpg";
const IMG_CORGI = "/images/products/pad-corgi.jpg";
const IMG_KANAGAWA = "/images/products/pad-kanagawa.jpg";
const IMG_DA_PU = "/images/products/pad-da-pu.jpg";
const IMG_CONG_THAI_HOC = "/images/products/pad-cong-thai-hoc.jpg";
const IMG_NI_FELT = "/images/products/pad-ni-felt.jpg";
const IMG_PHIM_TAT = "/images/products/pad-phim-tat.jpg";
const IMG_VU_TRU = "/images/products/pad-vu-tru.jpg";
const IMG_ESPORTS_CARBON = "/images/products/pad-esports-carbon.jpg";

const LEGACY_DUPLICATE_PRODUCT_IDS = [
  "prod-pad-meo-den-office",
  "prod-pad-meo-den-mid",
  "prod-pad-ho-cam-eco",
  "prod-pad-ho-cam-mid",
  "prod-pad-corgi-mid",
];

const SEED_PRODUCTS: SeedProduct[] = [
  // === 3 SẢN PHẨM GỐC TỪ GOOGLE DOCS ===
  {
    id: "prod-pad-meo-den",
    slug: "pad-meo-den-nullh2o",
    name: "Pad Mèo đen",
    latinName: "NULLH2O · Nền Xanh · 26x21cm",
    category: "Pad Mini 26x21",
    priceVnd: 55000,
    originalPriceVnd: 70000,
    weightLabel: "26x21(cm) · Vải bo viền",
    shortDesc:
      "Pad chuột mèo đen nền xanh, bo viền, chống trượt, chống nước, chống bẩn, giảm ma sát, độ bền cao. Nhỏ gọn tiện mang theo laptop đi học, làm việc văn phòng hoặc góc setup gọn nhẹ.",
    primaryImage: IMG_MEO,
    galleryImages: [IMG_MEO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "26x21(cm)" },
      { label: "Chất liệu", value: "Vải mịn bo viền, đế cao su chống trượt" },
      { label: "Họa tiết & màu sắc", value: "Mèo đen dễ thương trên nền xanh" },
      { label: "Tính năng", value: "Bo viền, chống trượt, chống nước, chống bẩn, giảm ma sát, độ bền cao" },
      { label: "Phong cách & đối tượng", value: "Tối giản, cute nhẹ nhàng, hợp văn phòng & sinh viên dùng laptop" },
    ],
    details: [
      {
        title: "Ưu điểm lót chuột NULLH2O 26x21cm",
        content:
          "Bề mặt vải dệt mịn giúp giảm ma sát cho chuột quang và chuột gaming, phủ lớp chống nước chống bẩn dễ lau sạch, viền may chắc chắn chống bong mép.",
        defaultOpen: true,
      },
    ],
    faqs: [
      {
        question: "Pad Mèo đen 26x21cm có chống nước và giặt được không?",
        answer:
          "Có. Bề mặt vải chống nước, chống bẩn nên nước đổ nhẹ có thể lau khô ngay; khi cần vệ sinh chỉ cần rửa nhẹ bằng nước sạch và phơi ráo.",
        defaultOpen: true,
      },
      {
        question: "Mẫu Pad Mèo đen hợp với sở thích và góc bàn nào?",
        answer:
          "Hợp với người yêu mèo, thích tông xanh mát mắt gọn gàng, bàn học nhỏ hoặc bỏ túi mang kèm laptop di chuyển.",
        defaultOpen: false,
      },
    ],
    relatedSlugs: ["pad-ho-cam-nullh2o", "pad-corgi-nullh2o", "pad-meo-den-deskmat-80x30"],
    hasVideo: 1,
    videoTitle: "Test chống nước & độ bám bàn của Pad Mèo đen NULLH2O 26x21",
    videoUrl: null,
    stock: 35,
  },
  {
    id: "prod-pad-ho-cam",
    slug: "pad-ho-cam-nullh2o",
    name: "Pad Hổ cam",
    latinName: "NULLH2O · Hổ Chibi Nền Cam · 26x21cm",
    category: "Pad Mini 26x21",
    priceVnd: 55000,
    originalPriceVnd: 70000,
    weightLabel: "26x21(cm) · Vải bo viền",
    shortDesc:
      "Pad chuột hổ chibi nền cam, bo viền, chống trượt, chống nước, chống bẩn, giảm ma sát, độ bền cao. Tông cam rực rỡ năng động, hoạt hình chibi cá tính, nổi bật góc học tập và làm việc.",
    primaryImage: IMG_HO,
    galleryImages: [IMG_HO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "26x21(cm)" },
      { label: "Chất liệu", value: "Vải mịn bo viền, đế cao su chống trượt" },
      { label: "Họa tiết & màu sắc", value: "Hổ chibi dễ thương trên nền cam ấm" },
      { label: "Tính năng", value: "Bo viền, chống trượt, chống nước, chống bẩn, giảm ma sát, độ bền cao" },
      { label: "Phong cách & đối tượng", value: "Chibi năng động, tươi sáng, hợp bạn trẻ thích màu cam ấm" },
    ],
    details: [
      {
        title: "Họa tiết Hổ Chibi sắc nét bền màu",
        content:
          "In chuyển nhiệt độ phân giải cao giữ màu cam rực rỡ không phai sau thời gian dài di chuột liên tục.",
        defaultOpen: true,
      },
    ],
    faqs: [
      {
        question: "Pad Hổ cam phù hợp với ai?",
        answer:
          "Rất hợp người thích phong cách chibi dễ thương nhưng năng động, thích tông màu cam nổi bật tạo cảm hứng học tập và làm việc.",
        defaultOpen: true,
      },
    ],
    relatedSlugs: ["pad-meo-den-nullh2o", "pad-corgi-nullh2o", "pad-ho-cam-deskmat-80x30"],
    hasVideo: 1,
    videoTitle: "Cận cảnh họa tiết Hổ Chibi nền cam NULLH2O",
    videoUrl: null,
    stock: 28,
  },
  {
    id: "prod-pad-corgi",
    slug: "pad-corgi-nullh2o",
    name: "Pad Corgi",
    latinName: "NULLH2O · Corgi Nền Hồng · 26x21cm",
    category: "Pad Mini 26x21",
    priceVnd: 55000,
    originalPriceVnd: 70000,
    weightLabel: "26x21(cm) · Vải bo viền",
    shortDesc:
      "Pad chuột chó corgi nền hồng, bo viền, chống trượt, chống nước, chống bẩn, giảm ma sát, độ bền cao. Tông hồng pastel ngọt ngào đáng yêu, hợp bạn nữ yêu thú cưng hoặc làm quà tặng nhỏ xinh.",
    primaryImage: IMG_CORGI,
    galleryImages: [IMG_CORGI],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "26x21(cm)" },
      { label: "Chất liệu", value: "Vải mịn bo viền, đế cao su chống trượt" },
      { label: "Họa tiết & màu sắc", value: "Chó Corgi mũm mĩm trên nền hồng pastel" },
      { label: "Tính năng", value: "Bo viền, chống trượt, chống nước, chống bẩn, giảm ma sát, độ bền cao" },
      { label: "Phong cách & đối tượng", value: "Dễ thương, nữ tính, ngọt ngào, hợp làm quà tặng & người yêu chó" },
    ],
    details: [
      {
        title: "Thiết kế Corgi nền hồng pastel siêu xinh",
        content:
          "Tông hồng dịu mắt phối cùng chú chó Corgi biểu cảm vui nhộn, vừa làm đẹp bàn làm việc vừa đảm bảo di chuột mượt êm, chống nước chống bẩn.",
        defaultOpen: true,
      },
    ],
    faqs: [
      {
        question: "Pad Corgi nền hồng có dễ bị dơ khi dùng hằng ngày không?",
        answer:
          "Bề mặt phủ chống bẩn và chống nước nên hạn chế bám bụi và mồ hôi tay, dễ lau vệ sinh giữ màu hồng luôn tươi mới.",
        defaultOpen: true,
      },
    ],
    relatedSlugs: ["pad-meo-den-nullh2o", "pad-ho-cam-nullh2o", "pad-corgi-deskmat-80x30"],
    hasVideo: 1,
    videoTitle: "Trên tay Pad Corgi nền hồng pastel NULLH2O 26x21cm",
    videoUrl: null,
    stock: 32,
  },

  // === CÁC BẢN CỠ LỚN CHO 3 MẪU CHIBI (KHÔNG TRÙNG CỠ) ===
  {
    id: "prod-pad-meo-den-deskmat",
    slug: "pad-meo-den-deskmat-80x30",
    name: "Pad Mèo đen Deskmat Lót Bàn Phím 80x30",
    latinName: "NULLH2O Deskmat · Mèo Đen Nền Xanh · 80x30cm",
    category: "Pad Deskmat 80x30",
    priceVnd: 139000,
    originalPriceVnd: 169000,
    weightLabel: "80x30(cm) · Lót bàn phím + chuột",
    shortDesc:
      "Thảm trải bàn Deskmat Mèo đen nền xanh kích thước lớn 80x30cm phủ trọn bàn phím cơ và chuột. Chống trượt toàn diện mặt bàn, chống nước cà phê, giảm âm gõ phím và bảo vệ mặt bàn gỗ.",
    primaryImage: IMG_MEO,
    galleryImages: [IMG_MEO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "80x30(cm) · Deskmat" },
      { label: "Chất liệu", value: "Vải dệt mật độ cao, đế cao su 3.5mm" },
      { label: "Phong cách", value: "Setup bàn làm việc gọn gàng, lót bàn phím cơ + chuột, yêu mèo" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-kanagawa-song-than-80x30", "pad-ho-cam-deskmat-80x30", "pad-corgi-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 16,
  },
  {
    id: "prod-pad-ho-cam-deskmat",
    slug: "pad-ho-cam-deskmat-80x30",
    name: "Pad Hổ cam Deskmat Trải Bàn 80x30",
    latinName: "NULLH2O Deskmat · Hổ Chibi Cam · 80x30cm",
    category: "Pad Deskmat 80x30",
    priceVnd: 149000,
    originalPriceVnd: 179000,
    weightLabel: "80x30(cm) · Vải chống nước",
    shortDesc:
      "Deskmat Hổ chibi nền cam 80x30cm trải trọn góc làm việc năng động, vừa kê bàn phím cơ vừa di chuột mượt giảm ma sát, bo viền siêu bền, chống trượt chống bẩn.",
    primaryImage: IMG_HO,
    galleryImages: [IMG_HO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "80x30(cm)" },
      { label: "Chất liệu", value: "Vải chống nước, bo viền khâu kín" },
      { label: "Phong cách", value: "Setup bàn phím cơ rực rỡ nổi bật, cá tính trẻ trung" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-meo-den-deskmat-80x30", "pad-corgi-deskmat-80x30", "pad-kanagawa-song-than-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 15,
  },
  {
    id: "prod-pad-corgi-deskmat",
    slug: "pad-corgi-deskmat-80x30",
    name: "Pad Corgi Hồng Deskmat 80x30",
    latinName: "NULLH2O Deskmat · Corgi Hồng · 80x30cm",
    category: "Pad Deskmat 80x30",
    priceVnd: 159000,
    originalPriceVnd: 190000,
    weightLabel: "80x30(cm) · Tông hồng pastel",
    shortDesc:
      "Thảm trải bàn Deskmat Corgi nền hồng kích cỡ 80x30cm lót cả bàn phím lẫn chuột, biến góc học tập làm việc trở nên siêu dễ thương và ngăn nắp, chống thấm nước và chống bám bẩn.",
    primaryImage: IMG_CORGI,
    galleryImages: [IMG_CORGI],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "80x30(cm)" },
      { label: "Chất liệu", value: "Vải mềm mượt phủ chống bẩn" },
      { label: "Phong cách", value: "Bàn học cute pastel, hợp nữ giới và người thích chó Corgi" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-corgi-pro-day-5mm-90x40", "pad-meo-den-deskmat-80x30", "pad-vu-tru-phi-hanh-gia-45x40"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 18,
  },
  {
    id: "prod-pad-meo-den-pro",
    slug: "pad-meo-den-gaming-pro-90x40",
    name: "Pad Mèo đen Gaming Pro XXL 90x40",
    latinName: "NULLH2O Pro · Micro-Weave · 90x40cm",
    category: "Pad Gaming Pro 90x40",
    priceVnd: 215000,
    originalPriceVnd: 260000,
    weightLabel: "90x40(cm) · Dày 4.5mm eSports",
    shortDesc:
      "Phiên bản flagship cỡ đại 90x40cm của dòng Pad Mèo đen nền xanh NULLH2O. Sợi dệt micro-weave giảm ma sát chuẩn eSports, bo viền thấp ngang mặt vải chống cấn tay, phủ nano chống nước 100%.",
    primaryImage: IMG_MEO,
    galleryImages: [IMG_MEO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O Pro" },
      { label: "Kích cỡ", value: "90x40(cm) · Dày 4.5mm" },
      { label: "Chất liệu", value: "Vải micro-weave cao cấp, đế Poron-grip" },
      { label: "Phong cách", value: "Game thủ eSports chuyên nghiệp, full bàn rộng rãi cao cấp" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-gaming-esports-carbon-90x40", "pad-corgi-pro-day-5mm-90x40", "pad-meo-den-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 12,
  },
  {
    id: "prod-pad-corgi-pro",
    slug: "pad-corgi-pro-day-5mm-90x40",
    name: "Pad Corgi Pro Cao Cấp Dày 5mm 90x40",
    latinName: "NULLH2O Ultra · Corgi Pastel · 90x40cm",
    category: "Pad Gaming Pro 90x40",
    priceVnd: 249000,
    originalPriceVnd: 299000,
    weightLabel: "90x40(cm) · Dày 5mm siêu êm",
    shortDesc:
      "Dòng cao cấp nhất 90x40cm dày 5mm siêu êm của Pad Corgi nền hồng NULLH2O. Vải dệt mật độ cao phủ nano chống nước chống bẩn tuyệt đối, bo viền chìm mượt mà, thích hợp làm quà tặng cao cấp hoặc full desk setup.",
    primaryImage: IMG_CORGI,
    galleryImages: [IMG_CORGI],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O Ultra" },
      { label: "Kích cỡ", value: "90x40(cm) · Dày 5mm" },
      { label: "Chất liệu", value: "Vải nano chống thấm, đệm 5mm cao cấp" },
      { label: "Phong cách", value: "Cao cấp sang trọng, cực êm tay, họa tiết Corgi hồng đáng yêu" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-meo-den-gaming-pro-90x40", "pad-corgi-deskmat-80x30", "pad-gaming-esports-carbon-90x40"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 10,
  },

  // === 7 DÒNG PAD MỚI ĐA DẠNG CHẤT LIỆU, MÀU SẮC & CÔNG NĂNG ===
  {
    id: "prod-pad-cong-thai-hoc",
    slug: "pad-cong-thai-hoc-ke-tay",
    name: "Pad Chuột Công Thái Học Đệm Cổ Tay Memory Foam",
    latinName: "NULLH2O Ergo · Tựa Cổ Tay · 26x21cm",
    category: "Pad Mini 26x21",
    priceVnd: 119000,
    originalPriceVnd: 149000,
    weightLabel: "26x21(cm) · Gối Memory Foam",
    shortDesc:
      "Pad chuột công thái học tích hợp gối đệm cổ tay bọt hoạt tính Memory Foam giúp nâng đỡ khớp cổ tay, giảm đau mỏi và hội chứng ống cổ tay cho dân văn phòng, lập trình viên và designer làm việc 8 tiếng mỗi ngày.",
    primaryImage: IMG_CONG_THAI_HOC,
    galleryImages: [IMG_CONG_THAI_HOC],
    specs: [
      { label: "Chất liệu", value: "Vải Lycra mịn + Đệm Memory Foam đàn hồi chậm" },
      { label: "Màu sắc", value: "Xanh xám trầm công sở" },
      { label: "Kích cỡ", value: "26x21(cm) · Gối cao 20mm" },
      { label: "Đối tượng", value: "Dân văn phòng, coder, kế toán hay mỏi cổ tay" },
    ],
    details: [
      {
        title: "Hỗ trợ cổ tay chuẩn công thái học",
        content: "Rãnh lõm ôm tự nhiên cổ tay giúp giữ đường thẳng cổ tay khi thao tác chuột liên tục.",
        defaultOpen: true,
      },
    ],
    faqs: [],
    relatedSlugs: ["pad-da-pu-van-phong-45x40", "pad-phim-tat-excel-vscode-80x30", "pad-ni-felt-xam-bac-au-45x40"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 28,
  },
  {
    id: "prod-pad-da-pu-minimal",
    slug: "pad-da-pu-van-phong-45x40",
    name: "Pad Da PU 2 Mặt Tối Giản Đen Xám",
    latinName: "NULLH2O Minimal · Da PU Chống Nước · 45x40cm",
    category: "Pad Cỡ Trung 45x40",
    priceVnd: 99000,
    originalPriceVnd: 125000,
    weightLabel: "45x40(cm) · Da PU 2 mặt lật",
    shortDesc:
      "Tấm lót chuột da PU cao cấp 2 mặt lật màu Đen Tuyền và Xám Tro tối giản, kháng nước cà phê và vết mực 100%, chỉ cần lau khăn ẩm là sạch bóng ngay lập tức, lý tưởng cho bàn làm việc hiện đại và doanh nhân.",
    primaryImage: IMG_DA_PU,
    galleryImages: [IMG_DA_PU],
    specs: [
      { label: "Chất liệu", value: "Da PU tổng hợp cao cấp chống thấm hai mặt" },
      { label: "Màu sắc", value: "Đen tuyền / Xám đá minimalist" },
      { label: "Kích cỡ", value: "45x40(cm) · Dày 2mm" },
      { label: "Tính năng", value: "Kháng nước 100%, không bám bụi, lật đổi màu linh hoạt" },
    ],
    details: [
      {
        title: "Chống nước tuyệt đối & dễ lau chùi",
        content: "Phù hợp người hay uống cà phê hoặc trà tại bàn làm việc, không thấm nước vào lõi pad.",
        defaultOpen: true,
      },
    ],
    faqs: [],
    relatedSlugs: ["pad-ni-felt-xam-bac-au-45x40", "pad-cong-thai-hoc-ke-tay", "pad-phim-tat-excel-vscode-80x30"],
    hasVideo: 1,
    videoTitle: "Test chống nước cà phê & đổi 2 mặt Da PU Minimal",
    videoUrl: null,
    stock: 30,
  },
  {
    id: "prod-pad-ni-felt-bac-au",
    slug: "pad-ni-felt-xam-bac-au-45x40",
    name: "Pad Nỉ Felt Xám Bắc Âu Scandinavian 45x40",
    latinName: "NULLH2O Nordic · Len Nỉ Ép · 45x40cm",
    category: "Pad Cỡ Trung 45x40",
    priceVnd: 129000,
    originalPriceVnd: 159000,
    weightLabel: "45x40(cm) · Nỉ ép cao cấp",
    shortDesc:
      "Thảm trải bàn chất liệu nỉ ép wool felt màu xám tro phong cách Bắc Âu Scandinavian tối giản, giúp giữ chắc bàn phím cơ, triệt âm vang gõ phím và tạo cảm giác ấm áp mộc mạc cho góc setup bàn gỗ.",
    primaryImage: IMG_NI_FELT,
    galleryImages: [IMG_NI_FELT],
    specs: [
      { label: "Chất liệu", value: "Vải nỉ len tổng hợp ép mật độ cao 4mm" },
      { label: "Màu sắc", value: "Xám lông chuột Bắc Âu" },
      { label: "Kích cỡ", value: "45x40(cm) · Kèm tab da trang trí" },
      { label: "Phong cách", value: "Scandinavian Minimalist, bàn gỗ, Mac setup" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-da-pu-van-phong-45x40", "pad-cong-thai-hoc-ke-tay", "pad-kanagawa-song-than-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 20,
  },
  {
    id: "prod-pad-phi-hanh-gia",
    slug: "pad-vu-tru-phi-hanh-gia-45x40",
    name: "Pad Vũ Trụ Phi Hành Gia Tinh Vân 45x40",
    latinName: "NULLH2O Cosmos · Sci-Fi Tím Xanh · 45x40cm",
    category: "Pad Cỡ Trung 45x40",
    priceVnd: 109000,
    originalPriceVnd: 139000,
    weightLabel: "45x40(cm) · Vải Smooth Speed",
    shortDesc:
      "Pad chuột họa tiết Phi hành gia trôi giữa dải ngân hà tinh vân tím xanh huyền bí, bề mặt vải Smooth Speed di chuột nhẹ lướt nhanh, bo viền chắc chắn, chống trượt và chống nước dành cho bạn trẻ yêu không gian vũ trụ sci-fi.",
    primaryImage: IMG_VU_TRU,
    galleryImages: [IMG_VU_TRU],
    specs: [
      { label: "Chất liệu", value: "Vải Smooth Glide + Đế cao su chống trượt 3mm" },
      { label: "Màu sắc", value: "Tím thiên hà & xanh tinh vân" },
      { label: "Kích cỡ", value: "45x40(cm)" },
      { label: "Phong cách", value: "Khoa học viễn tưởng, gaming nhẹ nhàng, setup đèn LED tím xanh" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-kanagawa-song-than-80x30", "pad-gaming-esports-carbon-90x40", "pad-meo-den-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 25,
  },
  {
    id: "prod-pad-kanagawa",
    slug: "pad-kanagawa-song-than-80x30",
    name: "Pad Sóng Thần Kanagawa Ukiyo-e 80x30",
    latinName: "NULLH2O Art · Xanh Nước Biển Nhật Bản · 80x30cm",
    category: "Pad Deskmat 80x30",
    priceVnd: 165000,
    originalPriceVnd: 199000,
    weightLabel: "80x30(cm) · Tranh Nhật chống nước",
    shortDesc:
      "Deskmat nghệ thuật lấy cảm hứng từ bức họa Sóng Lớn ngoài khơi Kanagawa với tông màu xanh dương nước biển sâu và bọt sóng trắng Nhật Bản Ukiyo-e. Chống thấm nước, bo viền tỉ mỉ, kê trọn bàn phím cơ và chuột.",
    primaryImage: IMG_KANAGAWA,
    galleryImages: [IMG_KANAGAWA],
    specs: [
      { label: "Chất liệu", value: "Vải mịn Jacquard in chuyển nhiệt sắc nét, dày 4mm" },
      { label: "Màu sắc", value: "Xanh dương nước biển & kem Nhật cổ điển" },
      { label: "Kích cỡ", value: "80x30(cm) · Deskmat toàn bàn" },
      { label: "Phong cách", value: "Nghệ thuật Nhật Bản Ukiyo-e, biển xanh đại dương" },
    ],
    details: [
      {
        title: "Họa tiết Sóng Thần xanh biển sắc nét",
        content: "Tông xanh navy pha bọt sóng trắng mang lại điểm nhấn nghệ thuật dịu mắt cho bàn làm việc và gaming.",
        defaultOpen: true,
      },
    ],
    faqs: [],
    relatedSlugs: ["pad-vu-tru-phi-hanh-gia-45x40", "pad-meo-den-deskmat-80x30", "pad-gaming-esports-carbon-90x40"],
    hasVideo: 1,
    videoTitle: "Cận cảnh bề mặt tranh Sóng Thần Kanagawa 80x30",
    videoUrl: null,
    stock: 22,
  },
  {
    id: "prod-pad-phim-tat-office",
    slug: "pad-phim-tat-excel-vscode-80x30",
    name: "Pad Phím Tắt Excel, Windows & VSCode 80x30",
    latinName: "NULLH2O Productivity · Cheat-Sheet Đen · 80x30cm",
    category: "Pad Deskmat 80x30",
    priceVnd: 145000,
    originalPriceVnd: 175000,
    weightLabel: "80x30(cm) · In bảng phím tắt",
    shortDesc:
      "Deskmat nền đen in sẵn bảng tổng hợp phím tắt thông dụng của Excel, Word, Windows và VSCode giúp sinh viên, kế toán, dân văn phòng và lập trình viên tăng tốc thao tác công việc hằng ngày, chống thấm nước và bền màu.",
    primaryImage: IMG_PHIM_TAT,
    galleryImages: [IMG_PHIM_TAT],
    specs: [
      { label: "Chất liệu", value: "Vải chống nước, mực in sắc nét chống phai, dày 3mm" },
      { label: "Màu sắc", value: "Đen tuyền phối chữ trắng vàng dễ đọc" },
      { label: "Kích cỡ", value: "80x30(cm)" },
      { label: "Đối tượng", value: "Lập trình viên, kế toán, sinh viên IT & văn phòng" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-da-pu-van-phong-45x40", "pad-cong-thai-hoc-ke-tay", "pad-ni-felt-xam-bac-au-45x40"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 27,
  },
  {
    id: "prod-pad-esports-carbon",
    slug: "pad-gaming-esports-carbon-90x40",
    name: "Pad Gaming eSports Poron Carbon 90x40",
    latinName: "NULLH2O eSports · Speed Đen Đỏ · 90x40cm",
    category: "Pad Gaming Pro 90x40",
    priceVnd: 279000,
    originalPriceVnd: 329000,
    weightLabel: "90x40(cm) · Đế Poron Nhật 4.5mm",
    shortDesc:
      "Pad chuột thi đấu eSports chuyên nghiệp cỡ XXL 90x40cm thiết kế tối giản sợi Carbon Đen phối viền Đỏ rực, không họa tiết rối mắt, bề mặt micro-weave Speed ma sát siêu thấp cùng đế Poron hít bàn chuẩn FPS Valorant/CS2.",
    primaryImage: IMG_ESPORTS_CARBON,
    galleryImages: [IMG_ESPORTS_CARBON],
    specs: [
      { label: "Chất liệu", value: "Sợi Carbon Micro-Weave + Đế Poron siêu bám" },
      { label: "Màu sắc", value: "Đen Carbon viền đỏ thể thao" },
      { label: "Kích cỡ", value: "90x40(cm) · Dày 4.5mm viền chìm" },
      { label: "Đối tượng", value: "Game thủ FPS/MOBA thi đấu chuyên nghiệp" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-meo-den-gaming-pro-90x40", "pad-kanagawa-song-than-80x30", "pad-vu-tru-phi-hanh-gia-45x40"],
    hasVideo: 1,
    videoTitle: "Test tốc độ rê chuột micro-weave trên Pad Carbon eSports",
    videoUrl: null,
    stock: 14,
  },
];

async function ensureUsersSeeded(db: AppDb): Promise<void> {
  const now = new Date().toISOString();
  const userCount = await db.get<{ cnt: number }>("SELECT COUNT(*) as cnt FROM users");
  if ((userCount?.cnt ?? 0) === 0) {
    const insertSql = `
      INSERT INTO users (id, username, password_hash, display_name, role, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `;
    await db.run(
      insertSql,
      "usr-admin-1",
      "admin",
      hashPassword("admin@123"),
      "admin",
      "ADMIN",
      now,
      now,
    );
    await db.run(
      insertSql,
      "usr-staff-1",
      "duocsi",
      hashPassword("duocsi@123"),
      "Tư Vấn Viên Minh Tâm",
      "STAFF",
      now,
      now,
    );
  }
}

async function ensureAgentCommerceSeeded(db: AppDb): Promise<void> {
  const now = new Date().toISOString();

  const shops = [
    {
      id: "shop-truong-son-mall",
      name: "NULLH2O Official Flagship",
      rating: 4.95,
      onTimeRate: 0.99,
      trustScore: 98,
      verified: 1,
      baseShip: 18000,
      location: "Hà Nội",
    },
    {
      id: "shop-dong-y-saigon",
      name: "GearHub Phụ Kiện Sài Gòn",
      rating: 4.82,
      onTimeRate: 0.96,
      trustScore: 94,
      verified: 1,
      baseShip: 14000,
      location: "TP. HCM",
    },
    {
      id: "shop-duoc-lieu-gia-tot",
      name: "Kho Phụ Kiện Giá Tốt",
      rating: 4.35,
      onTimeRate: 0.89,
      trustScore: 81,
      verified: 0,
      baseShip: 12000,
      location: "Bình Dương",
    },
    {
      id: "shop-thao-moc-hue",
      name: "Setup Desk Studio Huế",
      rating: 4.78,
      onTimeRate: 0.95,
      trustScore: 91,
      verified: 1,
      baseShip: 16000,
      location: "Thừa Thiên Huế",
    },
    {
      id: "shop-tiet-kiem-24h",
      name: "Siêu Thị Gear 24h",
      rating: 4.05,
      onTimeRate: 0.83,
      trustScore: 75,
      verified: 0,
      baseShip: 10000,
      location: "Đồng Nai",
    },
  ];

  const insertShopSql = `
    INSERT OR IGNORE INTO agent_shops (
      id, name, rating, on_time_rate, trust_score, verified, base_shipping_fee_vnd, location
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  for (const s of shops) {
    await db.run(
      insertShopSql,
      s.id,
      s.name,
      s.rating,
      s.onTimeRate,
      s.trustScore,
      s.verified,
      s.baseShip,
      s.location,
    );
  }

  const allProducts = await db.all<{
    id: string;
    name: string;
    category: string;
    price_vnd: number;
    stock: number;
  }>(
    `SELECT p.id, p.name, p.category, p.price_vnd, p.stock
     FROM products p
     WHERE p.is_active = 1
       AND NOT EXISTS (SELECT 1 FROM agent_offers o WHERE o.product_id = p.id)`,
  );
  if (allProducts.length === 0) {
    return;
  }

  const insertOfferSql = `
    INSERT OR IGNORE INTO agent_offers (
      id, product_id, shop_id, price_vnd, shipping_fee_vnd, stock, delivery_days, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const insertReviewSql = `
    INSERT OR IGNORE INTO agent_reviews (
      id, product_id, shop_id, author, rating, comment, verified_purchase, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `;

  const reviewAuthors = [
    "Bạn Nguyễn Minh Anh",
    "Anh Trần Hoàng Nam",
    "Chị Lê Thảo Vy",
    "Bạn Phạm Quốc Bảo",
    "Chị Đặng Thu Hà",
  ];

  for (let idx = 0; idx < allProducts.length; idx += 1) {
    const p = allProducts[idx]!;
    const basePrice = Math.max(10000, Number(p.price_vnd));
    const baseStock = Math.max(4, Number(p.stock));
    const offerTemplates = [
      {
        shop: shops[0],
        priceMult: 1.0,
        ship: 18000,
        stock: baseStock,
        days: 2,
      },
      {
        shop: shops[1],
        priceMult: 0.95,
        ship: 14000,
        stock: Math.max(3, baseStock + 5),
        days: 1,
      },
      {
        shop: shops[2],
        priceMult: 0.89,
        ship: 12000,
        stock: Math.max(5, baseStock + 10),
        days: 3,
      },
      {
        shop: idx % 2 === 0 ? shops[3] : shops[4],
        priceMult: idx % 2 === 0 ? 0.97 : 0.87,
        ship: idx % 2 === 0 ? 15000 : 10000,
        stock: Math.max(2, baseStock + 3),
        days: idx % 2 === 0 ? 2 : 4,
      },
    ];

    for (let oIdx = 0; oIdx < offerTemplates.length; oIdx += 1) {
      const tpl = offerTemplates[oIdx]!;
      const offerId = `off-${p.id}-${oIdx + 1}`;
      const priceVnd = Math.max(
        5000,
        Math.round((basePrice * tpl.priceMult) / 1000) * 1000,
      );
      await db.run(
        insertOfferSql,
        offerId,
        p.id,
        tpl.shop.id,
        priceVnd,
        tpl.ship,
        tpl.stock,
        tpl.days,
        now,
      );
    }

    const sampleComments = [
      `${p.name} in màu sắc nét, vải mịn di chuột rất mượt, bo viền chắc chắn không bị xù.`,
      `Giao siêu nhanh từ ${shops[1].name}, thử đổ giọt nước lên mặt pad trượt nước ngay, đế cao su bám bàn chắc.`,
      `Mua bên ${shops[2].name} giá mềm hơn hẳn, đóng gói cuộn gọn đẹp, không bị gãy nếp.`,
      `Hàng chính hãng ${shops[0].name} cực kỳ ưng ý, đặt trên bàn làm việc nhìn xinh hơn hẳn.`,
    ];

    for (let rIdx = 0; rIdx < sampleComments.length; rIdx += 1) {
      const comment = sampleComments[rIdx]!;
      const shop = offerTemplates[rIdx % offerTemplates.length]!.shop;
      const rating = rIdx === 3 && shop.rating < 4.4 ? 4 : 5;
      await db.run(
        insertReviewSql,
        `rev-${p.id}-${rIdx + 1}`,
        p.id,
        shop.id,
        reviewAuthors[(idx + rIdx) % reviewAuthors.length]!,
        rating,
        comment,
        now,
      );
    }
  }
}

async function ensureVouchersSeeded(db: AppDb): Promise<void> {
  const countRow = await db.get<{ cnt: number }>("SELECT COUNT(*) as cnt FROM vouchers");
  if ((countRow?.cnt ?? 0) > 0) return;

  const now = new Date().toISOString();
  const insertVoucherSql = `INSERT OR IGNORE INTO vouchers (
    id, code, title, discount_type, discount_value, max_discount_vnd, min_order_vnd,
    is_used, used_by_user_id, used_order_code, used_at, is_active, expires_at,
    note, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, NULL, 1, NULL, ?, ?, ?)`;

  await db.run(
    insertVoucherSql,
    "vch-seed-15k",
    "NULLH2O-15K",
    "Ưu đãi Pad 26x21 — Giảm 15.000 đ",
    "FIXED",
    15000,
    null,
    50000,
    "Voucher mẫu dùng 1 lần cho mọi Pad từ 50.000 đ",
    now,
    now,
  );

  await db.run(
    insertVoucherSql,
    "vch-seed-100k",
    "TSBC-CHAOMUNG-100K",
    "Ưu đãi Đơn Lớn — Giảm 100.000 đ",
    "FIXED",
    100000,
    null,
    180000,
    "Voucher mẫu dùng 1 lần cho đơn từ 180.000 đ",
    now,
    now,
  );

  await db.run(
    insertVoucherSql,
    "vch-seed-15pct",
    "TSBC-VIP15",
    "Ưu đãi Deskmat & Pro — Giảm 15% (tối đa 60.000 đ)",
    "PERCENT",
    15,
    60000,
    90000,
    "Voucher mẫu giảm 15% (tối đa 60k) cho đơn từ 90.000 đ",
    now,
    now,
  );
}

async function ensureCustomPadsSeeded(db: AppDb): Promise<void> {
  const countRow = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM custom_pad_orders",
  );
  if ((countRow?.cnt ?? 0) > 0) return;

  const insertSql = `INSERT OR IGNORE INTO custom_pad_orders (
    id, order_id, order_code, buyer_name, size_code, size_label,
    price_vnd, quantity, image_data, source_config_id, copies_count,
    is_public, created_at
  ) VALUES (?, NULL, ?, ?, ?, ?, ?, 1, ?, NULL, ?, 1, ?)`;

  const seeds = [
    {
      id: "cpo-seed-1",
      orderCode: "QACW-20261118-7101",
      buyerName: "Minh Tuấn · Hà Nội",
      sizeCode: "90x40",
      sizeLabel: "Gaming Pro XXL 90x40 cm",
      priceVnd: 229000,
      imageData: IMG_KANAGAWA,
      copiesCount: 24,
      createdAt: "2026-11-18T14:20:00.000Z",
    },
    {
      id: "cpo-seed-2",
      orderCode: "QACW-20261119-7102",
      buyerName: "Khánh Linh · TP.HCM",
      sizeCode: "80x30",
      sizeLabel: "Deskmat 80x30 cm",
      priceVnd: 169000,
      imageData: IMG_VU_TRU,
      copiesCount: 19,
      createdAt: "2026-11-19T09:45:00.000Z",
    },
    {
      id: "cpo-seed-3",
      orderCode: "QACW-20261120-7103",
      buyerName: "Gia Huy · Đà Nẵng",
      sizeCode: "45x40",
      sizeLabel: "Cỡ Trung 45x40 cm",
      priceVnd: 129000,
      imageData: IMG_ESPORTS_CARBON,
      copiesCount: 15,
      createdAt: "2026-11-20T16:10:00.000Z",
    },
    {
      id: "cpo-seed-4",
      orderCode: "QACW-20261121-7104",
      buyerName: "Thảo Nhi · Cần Thơ",
      sizeCode: "26x21",
      sizeLabel: "Mini 26x21 cm",
      priceVnd: 75000,
      imageData: IMG_CORGI,
      copiesCount: 12,
      createdAt: "2026-11-21T11:30:00.000Z",
    },
    {
      id: "cpo-seed-5",
      orderCode: "QACW-20261122-7105",
      buyerName: "Đức Anh · Hải Phòng",
      sizeCode: "80x30",
      sizeLabel: "Deskmat 80x30 cm",
      priceVnd: 169000,
      imageData: IMG_PHIM_TAT,
      copiesCount: 28,
      createdAt: "2026-11-22T08:15:00.000Z",
    },
    {
      id: "cpo-seed-6",
      orderCode: "QACW-20261124-7106",
      buyerName: "Quốc Bảo · Bình Dương",
      sizeCode: "90x40",
      sizeLabel: "Gaming Pro XXL 90x40 cm",
      priceVnd: 229000,
      imageData: IMG_MEO,
      copiesCount: 9,
      createdAt: "2026-11-24T19:05:00.000Z",
    },
    {
      id: "cpo-seed-7",
      orderCode: "QACW-20261125-7107",
      buyerName: "Ngọc Hân · Hà Nội",
      sizeCode: "45x40",
      sizeLabel: "Cỡ Trung 45x40 cm",
      priceVnd: 129000,
      imageData: IMG_HO,
      copiesCount: 11,
      createdAt: "2026-11-25T13:50:00.000Z",
    },
    {
      id: "cpo-seed-8",
      orderCode: "QACW-20261127-7108",
      buyerName: "Hoàng Long · TP.HCM",
      sizeCode: "80x30",
      sizeLabel: "Deskmat 80x30 cm",
      priceVnd: 169000,
      imageData: IMG_NI_FELT,
      copiesCount: 7,
      createdAt: "2026-11-27T10:00:00.000Z",
    },
  ];

  for (const s of seeds) {
    await db.run(
      insertSql,
      s.id,
      s.orderCode,
      s.buyerName,
      s.sizeCode,
      s.sizeLabel,
      s.priceVnd,
      s.imageData,
      s.copiesCount,
      s.createdAt,
    );
  }
}

export async function seedDatabase(db: AppDb): Promise<void> {
  const now = new Date().toISOString();

  const insertProductSql = `
    INSERT OR IGNORE INTO products (
      id, slug, name, latin_name, category, price_vnd, original_price_vnd,
      weight_label, short_desc, primary_image, gallery_json, specs_json,
      details_json, faqs_json, related_slugs_json, has_video, video_title,
      video_url, stock, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `;

  for (const p of SEED_PRODUCTS) {
    await db.run(
      insertProductSql,
      p.id,
      p.slug,
      p.name,
      p.latinName,
      p.category,
      p.priceVnd,
      p.originalPriceVnd,
      p.weightLabel,
      p.shortDesc,
      p.primaryImage,
      JSON.stringify(p.galleryImages),
      JSON.stringify(p.specs),
      JSON.stringify(p.details),
      JSON.stringify(p.faqs),
      JSON.stringify(p.relatedSlugs),
      p.hasVideo,
      p.videoTitle,
      p.videoUrl,
      p.stock,
      now,
      now,
    );
  }

  // Deactivate legacy excessive size duplicates and keep kept products' related_slugs updated
  for (const dupId of LEGACY_DUPLICATE_PRODUCT_IDS) {
    await db.run(
      "UPDATE products SET is_active = 0, updated_at = ? WHERE id = ? AND is_active = 1",
      now,
      dupId,
    );
    await db.run("DELETE FROM product_embeddings WHERE product_id = ?", dupId);
  }
  for (const p of SEED_PRODUCTS) {
    await db.run(
      "UPDATE products SET related_slugs_json = ? WHERE id = ?",
      JSON.stringify(p.relatedSlugs),
      p.id,
    );
  }

  const existingOrders = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM orders",
  );

  if ((existingOrders?.cnt ?? 0) === 0) {
    const insertOrderSql = `
      INSERT INTO orders (
        id, order_code, channel, customer_name, customer_phone, shipping_address,
        items_summary, total_vnd, payment_method, payment_status, order_status,
        note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const insertOrderItemSql = `
      INSERT INTO order_items (
        id, order_id, product_id, product_name, unit_price_vnd, quantity, subtotal_vnd
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    const seedOrders = [
      {
        id: "ord-8421",
        orderCode: "QACW-20261116-8421",
        channel: "AI MCP",
        customerName: "Nguyễn Hoàng Nam",
        customerPhone: "0913892892",
        shippingAddress: "18 Trần Hưng Đạo, Hoàn Kiếm, Hà Nội",
        itemsSummary: "Pad Mèo đen x1",
        totalVnd: 55000,
        paymentMethod: "BANK_TRANSFER",
        paymentStatus: "paid",
        orderStatus: "confirmed",
        note: "Đặt qua trợ lý AI tư vấn pad mèo đen chống nước",
        createdAt: "2026-11-16T09:15:00.000Z",
        items: [
          {
            id: "oi-8421-1",
            productId: "prod-pad-meo-den",
            productName: "Pad Mèo đen",
            unitPriceVnd: 55000,
            quantity: 1,
          },
        ],
      },
      {
        id: "ord-8420",
        orderCode: "QACW-20261116-8420",
        channel: "Zalo",
        customerName: "Trần Thùy Linh",
        customerPhone: "0988415415",
        shippingAddress: "45 Lê Lợi, Hải Châu, Đà Nẵng",
        itemsSummary: "Pad Corgi Hồng Deskmat 80x30 x1",
        totalVnd: 159000,
        paymentMethod: "COD",
        paymentStatus: "unpaid",
        orderStatus: "new",
        note: "Giao giờ hành chính",
        createdAt: "2026-11-16T10:30:00.000Z",
        items: [
          {
            id: "oi-8420-1",
            productId: "prod-pad-corgi-deskmat",
            productName: "Pad Corgi Hồng Deskmat 80x30",
            unitPriceVnd: 159000,
            quantity: 1,
          },
        ],
      },
      {
        id: "ord-8419",
        orderCode: "QACW-20261116-8419",
        channel: "Web",
        customerName: "Vũ Đình Cường",
        customerPhone: "0904321321",
        shippingAddress: "102 Nguyễn Huệ, Quận 1, TP. HCM",
        itemsSummary: "Pad Hổ cam x1, Pad Corgi x1",
        totalVnd: 110000,
        paymentMethod: "BANK_TRANSFER",
        paymentStatus: "paid",
        orderStatus: "shipping",
        note: "Đóng gói kỹ tặng kèm",
        createdAt: "2026-11-16T11:20:00.000Z",
        items: [
          {
            id: "oi-8419-1",
            productId: "prod-pad-ho-cam",
            productName: "Pad Hổ cam",
            unitPriceVnd: 55000,
            quantity: 1,
          },
          {
            id: "oi-8419-2",
            productId: "prod-pad-corgi",
            productName: "Pad Corgi",
            unitPriceVnd: 55000,
            quantity: 1,
          },
        ],
      },
      {
        id: "ord-8418",
        orderCode: "QACW-20261116-8418",
        channel: "AI MCP",
        customerName: "Đỗ Khắc Khiêm",
        customerPhone: "0972668668",
        shippingAddress: "77 Cầu Giấy, Hà Nội",
        itemsSummary: "Pad Mèo đen Gaming Pro XXL 90x40 x1",
        totalVnd: 215000,
        paymentMethod: "COD",
        paymentStatus: "unpaid",
        orderStatus: "new",
        note: "",
        createdAt: "2026-11-16T13:45:00.000Z",
        items: [
          {
            id: "oi-8418-1",
            productId: "prod-pad-meo-den-pro",
            productName: "Pad Mèo đen Gaming Pro XXL 90x40",
            unitPriceVnd: 215000,
            quantity: 1,
          },
        ],
      },
    ];

    for (const o of seedOrders) {
      await db.run(
        insertOrderSql,
        o.id,
        o.orderCode,
        o.channel,
        o.customerName,
        o.customerPhone,
        o.shippingAddress,
        o.itemsSummary,
        o.totalVnd,
        o.paymentMethod,
        o.paymentStatus,
        o.orderStatus,
        o.note,
        o.createdAt,
        o.createdAt,
      );
      for (const item of o.items) {
        await db.run(
          insertOrderItemSql,
          item.id,
          o.id,
          item.productId,
          item.productName,
          item.unitPriceVnd,
          item.quantity,
          item.unitPriceVnd * item.quantity,
        );
      }
    }
  }

  const existingMcpLogs = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM mcp_logs",
  );
  if ((existingMcpLogs?.cnt ?? 0) === 0) {
    const insertMcpLogSql = `
      INSERT INTO mcp_logs (id, tool_name, request_summary, response_status, duration_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    await db.run(
      insertMcpLogSql,
      "mcp-seed-1",
      "list_products",
      "category=Pad Mini 26x21",
      "OK",
      12,
      "2026-11-16T09:10:00.000Z",
    );
    await db.run(
      insertMcpLogSql,
      "mcp-seed-2",
      "create_order",
      "orderCode=QACW-20261116-8421 (55.000 đ)",
      "OK",
      24,
      "2026-11-16T09:15:00.000Z",
    );
  }

  await ensureUsersSeeded(db);
  await ensureAgentCommerceSeeded(db);
  await ensureVouchersSeeded(db);
  await ensureCustomPadsSeeded(db);
}
