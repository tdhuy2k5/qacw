import { ServiceError } from "@/lib/errors";

export interface GeoUnit {
  code: number;
  name: string;
}

export interface ReverseGeocodeResult {
  streetAddress: string;
  ward: string;
  district: string;
  province: string;
  fullAddress: string;
  lat: number;
  lng: number;
  googleMapsUrl: string;
}

const FALLBACK_PROVINCES: GeoUnit[] = [
  { code: 1, name: "Thành phố Hà Nội" },
  { code: 79, name: "Thành phố Hồ Chí Minh" },
  { code: 48, name: "Thành phố Đà Nẵng" },
  { code: 31, name: "Thành phố Hải Phòng" },
  { code: 92, name: "Thành phố Cần Thơ" },
  { code: 46, name: "Thành phố Huế" },
  { code: 2, name: "Tỉnh Hà Giang" },
  { code: 4, name: "Tỉnh Cao Bằng" },
  { code: 6, name: "Tỉnh Bắc Kạn" },
  { code: 8, name: "Tỉnh Tuyên Quang" },
  { code: 10, name: "Tỉnh Lào Cai" },
  { code: 11, name: "Tỉnh Điện Biên" },
  { code: 12, name: "Tỉnh Lai Châu" },
  { code: 14, name: "Tỉnh Sơn La" },
  { code: 15, name: "Tỉnh Yên Bái" },
  { code: 17, name: "Tỉnh Hoà Bình" },
  { code: 19, name: "Tỉnh Thái Nguyên" },
  { code: 20, name: "Tỉnh Lạng Sơn" },
  { code: 22, name: "Tỉnh Quảng Ninh" },
  { code: 24, name: "Tỉnh Bắc Giang" },
  { code: 25, name: "Tỉnh Phú Thọ" },
  { code: 26, name: "Tỉnh Vĩnh Phúc" },
  { code: 27, name: "Tỉnh Bắc Ninh" },
  { code: 30, name: "Tỉnh Hải Dương" },
  { code: 33, name: "Tỉnh Hưng Yên" },
  { code: 34, name: "Tỉnh Thái Bình" },
  { code: 35, name: "Tỉnh Hà Nam" },
  { code: 36, name: "Tỉnh Nam Định" },
  { code: 37, name: "Tỉnh Ninh Bình" },
  { code: 38, name: "Tỉnh Thanh Hóa" },
  { code: 40, name: "Tỉnh Nghệ An" },
  { code: 42, name: "Tỉnh Hà Tĩnh" },
  { code: 44, name: "Tỉnh Quảng Bình" },
  { code: 45, name: "Tỉnh Quảng Trị" },
  { code: 49, name: "Tỉnh Quảng Nam" },
  { code: 51, name: "Tỉnh Quảng Ngãi" },
  { code: 52, name: "Tỉnh Bình Định" },
  { code: 54, name: "Tỉnh Phú Yên" },
  { code: 56, name: "Tỉnh Khánh Hòa" },
  { code: 58, name: "Tỉnh Ninh Thuận" },
  { code: 60, name: "Tỉnh Bình Thuận" },
  { code: 62, name: "Tỉnh Kon Tum" },
  { code: 64, name: "Tỉnh Gia Lai" },
  { code: 66, name: "Tỉnh Đắk Lắk" },
  { code: 67, name: "Tỉnh Đắk Nông" },
  { code: 68, name: "Tỉnh Lâm Đồng" },
  { code: 70, name: "Tỉnh Bình Phước" },
  { code: 72, name: "Tỉnh Tây Ninh" },
  { code: 74, name: "Tỉnh Bình Dương" },
  { code: 75, name: "Tỉnh Đồng Nai" },
  { code: 77, name: "Tỉnh Bà Rịa - Vũng Tàu" },
  { code: 80, name: "Tỉnh Long An" },
  { code: 82, name: "Tỉnh Tiền Giang" },
  { code: 83, name: "Tỉnh Bến Tre" },
  { code: 84, name: "Tỉnh Trà Vinh" },
  { code: 86, name: "Tỉnh Vĩnh Long" },
  { code: 87, name: "Tỉnh Đồng Tháp" },
  { code: 89, name: "Tỉnh An Giang" },
  { code: 91, name: "Tỉnh Kiên Giang" },
  { code: 93, name: "Tỉnh Hậu Giang" },
  { code: 94, name: "Tỉnh Sóc Trăng" },
  { code: 95, name: "Tỉnh Bạc Liêu" },
  { code: 96, name: "Tỉnh Cà Mau" },
];

const unitCache = new Map<string, GeoUnit[]>();

export async function listVnAdminUnits(params: {
  provinceCode?: number;
  districtCode?: number;
  level?: "wards";
}): Promise<GeoUnit[]> {
  if (params.districtCode && Number.isFinite(params.districtCode)) {
    const key = `d:${params.districtCode}`;
    const cached = unitCache.get(key);
    if (cached) return cached;

    try {
      const res = await fetch(
        `https://provinces.open-api.vn/api/v1/d/${params.districtCode}?depth=2`,
        { signal: AbortSignal.timeout(5000) },
      );
      if (res.ok) {
        const json = (await res.json()) as { wards?: Array<{ code: number; name: string }> };
        const wards = (json.wards ?? []).map((w) => ({ code: w.code, name: w.name }));
        unitCache.set(key, wards);
        return wards;
      }
    } catch {
      // fallback to empty list so user can type ward cleanly
    }
    return [];
  }

  if (params.provinceCode && Number.isFinite(params.provinceCode) && params.level === "wards") {
    const key = `pw:${params.provinceCode}`;
    const cached = unitCache.get(key);
    if (cached) return cached;

    try {
      const res = await fetch(
        `https://provinces.open-api.vn/api/v2/p/${params.provinceCode}?depth=2`,
        { signal: AbortSignal.timeout(5000) },
      );
      if (res.ok) {
        const json = (await res.json()) as { wards?: Array<{ code: number; name: string }> };
        const wards = (json.wards ?? []).map((w) => ({ code: w.code, name: w.name }));
        unitCache.set(key, wards);
        return wards;
      }
    } catch {
      // fallback to empty list
    }
    return [];
  }

  if (params.provinceCode && Number.isFinite(params.provinceCode)) {
    const key = `p:${params.provinceCode}`;
    const cached = unitCache.get(key);
    if (cached) return cached;

    try {
      const res = await fetch(
        `https://provinces.open-api.vn/api/v1/p/${params.provinceCode}?depth=2`,
        { signal: AbortSignal.timeout(5000) },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          districts?: Array<{ code: number; name: string }>;
        };
        const districts = (json.districts ?? []).map((d) => ({
          code: d.code,
          name: d.name,
        }));
        unitCache.set(key, districts);
        return districts;
      }
    } catch {
      // fallback to empty list so user can type district cleanly
    }
    return [];
  }

  const cachedProvinces = unitCache.get("provinces");
  if (cachedProvinces) return cachedProvinces;

  try {
    const res = await fetch("https://provinces.open-api.vn/api/v1/p/", {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const list = (await res.json()) as Array<{ code: number; name: string }>;
      const provinces = list.map((p) => ({ code: p.code, name: p.name }));
      if (provinces.length > 0) {
        unitCache.set("provinces", provinces);
        return provinces;
      }
    }
  } catch {
    // use built-in 63 provinces fallback
  }
  return FALLBACK_PROVINCES;
}

function normalizeMatchText(s: string): string {
  return s
    .toLowerCase()
    .replace(/^(thành phố|tỉnh|tp\.?|quận|huyện|thị xã|phường|xã|thị trấn)\s+/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

function isSubWardMicroPlace(name: string): boolean {
  return /^(khu\s*phố|kp\.?|tổ(\s+dân\s+phố)?|ấp|thôn|xóm|bản|khóm|buôn)(?=$|[\s,./0-9-])/i.test(
    name.trim(),
  );
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
): Promise<ReverseGeocodeResult> {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    throw new ServiceError("VALIDATION_ERROR", "Tọa độ GPS không hợp lệ.", 400);
  }

  const googleMapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

  const photonPromise = fetch(
    `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
    {
      headers: {
        "User-Agent": "TruongSonBaoCac-QACW/1.0 (+https://truongsonbaocac.local)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    },
  ).then(async (r) => {
    if (!r.ok) throw new Error(`Photon HTTP ${r.status}`);
    const data = (await r.json()) as {
      features?: Array<{ properties?: Record<string, string | undefined> }>;
    };
    return data.features?.[0]?.properties ?? null;
  });

  const bdcPromise = fetch(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=vi`,
    {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    },
  ).then(async (r) => {
    if (!r.ok) throw new Error(`BigDataCloud HTTP ${r.status}`);
    return (await r.json()) as {
      principalSubdivision?: string;
      city?: string;
      locality?: string;
      localityInfo?: {
        administrative?: Array<{
          name?: string;
          description?: string;
          adminLevel?: number;
          order?: number;
        }>;
      };
    };
  });

  const [photonRes, bdcRes] = await Promise.allSettled([photonPromise, bdcPromise]);
  const pProps = photonRes.status === "fulfilled" ? photonRes.value : null;
  const bdc = bdcRes.status === "fulfilled" ? bdcRes.value : null;

  if (!pProps && !bdc) {
    throw new ServiceError(
      "GEOCODE_UNAVAILABLE",
      "Không lấy được chi tiết địa chỉ từ tọa độ GPS. Quý khách vui lòng chọn Tỉnh/Quận hoặc nhập tay bên dưới.",
      502,
    );
  }

  const rawProvince =
    bdc?.principalSubdivision ||
    pProps?.city ||
    pProps?.state ||
    bdc?.city ||
    "";

  const provinces = await listVnAdminUnits({});
  const rawProvNorm = normalizeMatchText(rawProvince);
  const matchedProvinceObj = provinces.find((p) => {
    const pn = normalizeMatchText(p.name);
    return (
      rawProvNorm &&
      (pn === rawProvNorm || rawProvNorm.includes(pn) || pn.includes(rawProvNorm))
    );
  });
  const matchedProvince = matchedProvinceObj?.name || rawProvince;

  const adminEntries = (bdc?.localityInfo?.administrative ?? []).filter(
    (a) => (a.adminLevel ?? 0) >= 5 && a.name,
  );
  const bdcWardEntry = [...adminEntries]
    .reverse()
    .find((a) => /^(phường|xã|thị trấn)(?=$|[\s,./-])/i.test((a.description ?? "").trim()));
  const bdcDistrictEntry = adminEntries.find((a) =>
    /^(quận|huyện|thị xã|thành phố)(?=$|[\s,./-])/i.test((a.description ?? "").trim()),
  );

  // Classify Photon locality/district properly:
  // "Khu phố 9", "Ấp...", "Tổ..." are micro-places inside streetAddress, NEVER Phường/Xã.
  const microParts: string[] = [];
  const pushMicro = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    if (!microParts.some((m) => normalizeMatchText(m) === normalizeMatchText(clean))) {
      microParts.push(clean);
    }
  };
  let rawWard = bdcWardEntry?.name || "";
  let rawDistrict = bdcDistrictEntry?.name || "";

  const photonLoc = pProps?.locality?.trim() ?? "";
  const photonDist = pProps?.district?.trim() ?? pProps?.county?.trim() ?? "";

  if (photonLoc) {
    if (isSubWardMicroPlace(photonLoc)) {
      pushMicro(photonLoc);
    } else if (!rawWard) {
      rawWard = photonLoc;
    }
  }

  if (photonDist) {
    if (isSubWardMicroPlace(photonDist)) {
      pushMicro(photonDist);
    } else if (
      normalizeMatchText(photonDist) === normalizeMatchText(rawWard) ||
      /^(phường|xã|thị trấn)(?=$|[\s,./-])/i.test(photonDist)
    ) {
      if (!rawWard) rawWard = photonDist;
    } else if (!rawDistrict) {
      rawDistrict = photonDist;
    }
  }

  if (bdc?.locality) {
    if (isSubWardMicroPlace(bdc.locality)) {
      pushMicro(bdc.locality);
    } else if (!rawWard) {
      rawWard = bdc.locality;
    }
  }

  // Canonicalize ward against v2 wards list of the matched province (so "Linh Xuân" -> "Phường Linh Xuân")
  if (matchedProvinceObj && rawWard) {
    const pWards = await listVnAdminUnits({
      provinceCode: matchedProvinceObj.code,
      level: "wards",
    });
    const wNorm = normalizeMatchText(rawWard);
    const matchedWardObj = pWards.find((w) => normalizeMatchText(w.name) === wNorm);
    if (matchedWardObj) {
      rawWard = matchedWardObj.name;
    }
  }

  const baseStreet =
    [pProps?.housenumber, pProps?.street].filter(Boolean).join(" ").trim() ||
    pProps?.name ||
    "";
  const streetAddress = [baseStreet, ...microParts]
    .filter((s) => s && s.trim().length > 0)
    .join(", ");

  const dedupedDistrict =
    normalizeMatchText(rawDistrict) === normalizeMatchText(matchedProvince) ||
    normalizeMatchText(rawDistrict) === normalizeMatchText(rawWard)
      ? ""
      : rawDistrict;
  const dedupedWard =
    normalizeMatchText(rawWard) === normalizeMatchText(dedupedDistrict)
      ? ""
      : rawWard;

  const fullAddress = [streetAddress, dedupedWard, dedupedDistrict, matchedProvince]
    .filter((part) => part && part.trim().length > 0)
    .join(", ");

  return {
    streetAddress,
    ward: dedupedWard,
    district: dedupedDistrict,
    province: matchedProvince,
    fullAddress,
    lat,
    lng,
    googleMapsUrl,
  };
}
