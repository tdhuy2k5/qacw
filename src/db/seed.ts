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
    relatedSlugs: ["pad-ho-cam-nullh2o", "pad-corgi-nullh2o", "pad-meo-den-size-m-45x40"],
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
    relatedSlugs: ["pad-meo-den-nullh2o", "pad-corgi-nullh2o", "pad-ho-cam-size-m-45x40"],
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
    relatedSlugs: ["pad-meo-den-nullh2o", "pad-ho-cam-nullh2o", "pad-corgi-pastel-45x40"],
    hasVideo: 1,
    videoTitle: "Trên tay Pad Corgi nền hồng pastel NULLH2O 26x21cm",
    videoUrl: null,
    stock: 32,
  },

  // === CÁC BẢN NHÂN BẢN VỚI MỨC GIÁ & KÍCH CỠ KHÁC NHAU ĐỂ SO SÁNH ===
  {
    id: "prod-pad-meo-den-office",
    slug: "pad-meo-den-van-phong-26x21",
    name: "Pad Mèo đen Bản Văn Phòng Dày 4mm",
    latinName: "NULLH2O Office · Nền Xanh Trầm · 26x21cm",
    category: "Pad Mini 26x21",
    priceVnd: 69000,
    originalPriceVnd: 85000,
    weightLabel: "26x21(cm) · Dày 4mm êm tay",
    shortDesc:
      "Phiên bản nâng cấp độ dày 4mm êm cổ tay của Pad Mèo đen nền xanh NULLH2O. Bo viền chìm chống cấn tay, chống trượt, chống nước, phù hợp dân văn phòng và lập trình viên làm việc cả ngày.",
    primaryImage: IMG_MEO,
    galleryImages: [IMG_MEO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "26x21(cm) · Độ dày 4mm" },
      { label: "Chất liệu", value: "Vải Control êm, cao su non 4mm" },
      { label: "Phong cách", value: "Văn phòng tối giản, đỡ mỏi cổ tay, tông xanh dịu mắt" },
    ],
    details: [
      {
        title: "Nâng cấp đệm cao su 4mm",
        content: "Giảm áp lực cổ tay khi dùng chuột liên tục 8 tiếng văn phòng.",
        defaultOpen: true,
      },
    ],
    faqs: [],
    relatedSlugs: ["pad-meo-den-nullh2o", "pad-meo-den-size-m-45x40"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 24,
  },
  {
    id: "prod-pad-ho-cam-eco",
    slug: "pad-ho-cam-tiet-kiem-26x21",
    name: "Pad Hổ cam Bản Tiêu Chuẩn Tiết Kiệm",
    latinName: "NULLH2O Lite · Hổ Chibi Nền Cam · 26x21cm",
    category: "Pad Mini 26x21",
    priceVnd: 49000,
    originalPriceVnd: 60000,
    weightLabel: "26x21(cm) · Mỏng nhẹ 2mm",
    shortDesc:
      "Bản giá tốt siêu tiết kiệm của Pad Hổ cam chibi nền cam thương hiệu NULLH2O. Mỏng nhẹ 2mm dễ cuộn bỏ balo mang đi học, chống trượt, chống nước, độ bền cao, hợp học sinh sinh viên ngân sách rẻ.",
    primaryImage: IMG_HO,
    galleryImages: [IMG_HO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O Lite" },
      { label: "Kích cỡ", value: "26x21(cm) · Độ dày 2mm" },
      { label: "Chất liệu", value: "Vải nhẹ bo viền" },
      { label: "Phong cách", value: "Giá rẻ tiết kiệm cho sinh viên, gọn nhẹ di động" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-ho-cam-nullh2o", "pad-corgi-nullh2o"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 45,
  },
  {
    id: "prod-pad-meo-den-mid",
    slug: "pad-meo-den-size-m-45x40",
    name: "Pad Mèo đen Size M Gaming Speed",
    latinName: "NULLH2O Speed · Nền Xanh · 45x40cm",
    category: "Pad Cỡ Trung 45x40",
    priceVnd: 95000,
    originalPriceVnd: 120000,
    weightLabel: "45x40(cm) · Vải Speed 3mm",
    shortDesc:
      "Pad chuột Mèo đen nền xanh mở rộng kích cỡ 45x40cm không gian vẩy chuột rộng rãi cho game FPS/MOBA. Vải Speed giảm ma sát tối đa, bo viền chắc chắn, chống nước, chống bẩn.",
    primaryImage: IMG_MEO,
    galleryImages: [IMG_MEO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "45x40(cm) · Dày 3mm" },
      { label: "Chất liệu", value: "Vải Speed mượt, đế cao su tự nhiên" },
      { label: "Phong cách", value: "Chơi game FPS cần di chuyển rộng, tông xanh mèo đen cá tính" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-ho-cam-size-m-45x40", "pad-meo-den-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 22,
  },
  {
    id: "prod-pad-ho-cam-mid",
    slug: "pad-ho-cam-size-m-45x40",
    name: "Pad Hổ cam Chibi Size M Control",
    latinName: "NULLH2O Control · Hổ Cam · 45x40cm",
    category: "Pad Cỡ Trung 45x40",
    priceVnd: 99000,
    originalPriceVnd: 125000,
    weightLabel: "45x40(cm) · Vải Control",
    shortDesc:
      "Pad chuột Hổ chibi nền cam cỡ trung 45x40cm bề mặt vải Control kiểm soát từng pixel chuẩn xác cho thiết kế đồ họa và gaming. Bo viền chống sờn, chống trượt, chống nước.",
    primaryImage: IMG_HO,
    galleryImages: [IMG_HO],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "45x40(cm)" },
      { label: "Chất liệu", value: "Vải Control bám chuột chính xác" },
      { label: "Phong cách", value: "Thiết kế đồ họa, chỉnh ảnh, gaming cân bằng, màu cam chibi" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-corgi-pastel-45x40", "pad-ho-cam-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 19,
  },
  {
    id: "prod-pad-corgi-mid",
    slug: "pad-corgi-pastel-45x40",
    name: "Pad Corgi Hồng Pastel Size M",
    latinName: "NULLH2O Pastel · Corgi Hồng · 45x40cm",
    category: "Pad Cỡ Trung 45x40",
    priceVnd: 109000,
    originalPriceVnd: 135000,
    weightLabel: "45x40(cm) · Vải mịn pastel",
    shortDesc:
      "Pad Corgi nền hồng bản cỡ trung 45x40cm rộng rãi thoải mái, họa tiết chó corgi siêu cưng hợp bạn nữ thích setup bàn học cute, chống nước chống bẩn, làm quà tặng sinh nhật cực ý nghĩa.",
    primaryImage: IMG_CORGI,
    galleryImages: [IMG_CORGI],
    specs: [
      { label: "Thương hiệu", value: "NULLH2O" },
      { label: "Kích cỡ", value: "45x40(cm)" },
      { label: "Chất liệu", value: "Vải mịn bo viền hồng đồng màu" },
      { label: "Phong cách", value: "Cute, dễ thương, quà tặng bạn gái, góc setup nữ tính" },
    ],
    details: [],
    faqs: [],
    relatedSlugs: ["pad-corgi-nullh2o", "pad-corgi-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 20,
  },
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
    relatedSlugs: ["pad-ho-cam-deskmat-80x30", "pad-corgi-deskmat-80x30"],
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
    relatedSlugs: ["pad-meo-den-deskmat-80x30", "pad-corgi-deskmat-80x30"],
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
    relatedSlugs: ["pad-corgi-pro-day-5mm-90x40", "pad-meo-den-deskmat-80x30"],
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
    relatedSlugs: ["pad-corgi-pro-day-5mm-90x40", "pad-meo-den-deskmat-80x30"],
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
    relatedSlugs: ["pad-meo-den-gaming-pro-90x40", "pad-corgi-deskmat-80x30"],
    hasVideo: 0,
    videoTitle: null,
    videoUrl: null,
    stock: 10,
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

  const existingOffers = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM agent_offers",
  );
  if ((existingOffers?.cnt ?? 0) > 0) {
    return;
  }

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
  }>("SELECT id, name, category, price_vnd, stock FROM products WHERE is_active = 1");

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

  await db.run(
    `INSERT OR IGNORE INTO agent_wallets (user_id, balance_vnd, updated_at)
     VALUES ('usr-guest-agent', 10000000, ?)`,
    now,
  );

  await db.run(
    `INSERT OR IGNORE INTO agent_credit_transactions (
       id, user_id, amount_vnd, type, balance_after_vnd, reference_id, note, created_at
     ) VALUES ('txn-seed-guest-1', 'usr-guest-agent', 10000000, 'TOPUP', 10000000, NULL, 'Số dư Credit khởi tạo cho Agent Commerce', ?)`,
    now,
  );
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

export async function seedDatabase(db: AppDb): Promise<void> {
  const now = new Date().toISOString();

  const existingProducts = await db.get<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM products",
  );
  if ((existingProducts?.cnt ?? 0) === 0) {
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
}
