"use client";

import { useEffect, useState } from "react";
import { LocateFixed, MapPin, PencilLine, Phone } from "lucide-react";
import type { UserAddressItem } from "@/types/domain";

interface GeoUnit {
  code: number;
  name: string;
}

interface AddressSelectorBlockProps {
  addresses: UserAddressItem[];
  value: string;
  onChange: (fullAddress: string) => void;
  onSelectSavedAddress?: (addr: UserAddressItem) => void;
  currentPhone?: string;
  onSelectPhone?: (phone: string) => void;
  onGeoCapture?: (coords: {
    lat: number;
    lng: number;
    province: string;
    district: string;
    ward: string;
    streetAddress: string;
  }) => void;
  theme?: "light" | "dark";
  defaultOpenBuilder?: boolean;
  saveToBookChecked?: boolean;
  onSaveToBookChange?: (checked: boolean) => void;
  saveLabel?: string;
  onSaveLabelChange?: (label: string) => void;
  canSaveToBook?: boolean;
}

function normUnit(s: string): string {
  return s
    .toLowerCase()
    .replace(/^(thành phố|tỉnh|tp\.?|quận|huyện|thị xã|phường|xã|thị trấn)\s+/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

export function AddressSelectorBlock({
  addresses,
  value,
  onChange,
  onSelectSavedAddress,
  currentPhone,
  onSelectPhone,
  onGeoCapture,
  theme = "light",
  defaultOpenBuilder = false,
  saveToBookChecked = false,
  onSaveToBookChange,
  saveLabel = "Địa chỉ mới",
  onSaveLabelChange,
  canSaveToBook = false,
}: AddressSelectorBlockProps) {
  const isDark = theme === "dark";
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(defaultOpenBuilder);
  const [locating, setLocating] = useState(false);
  const [geoWarning, setGeoWarning] = useState<string | null>(null);
  const [mapsUrl, setMapsUrl] = useState<string | null>(null);

  const [provinces, setProvinces] = useState<GeoUnit[]>([]);
  const [districts, setDistricts] = useState<GeoUnit[]>([]);
  const [wards, setWards] = useState<GeoUnit[]>([]);

  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [latLng, setLatLng] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!showBuilder || provinces.length > 0) return;
    fetch("/api/geo/vn")
      .then((r) => r.json())
      .then((json: { ok: boolean; data?: { items: GeoUnit[] } }) => {
        if (json.ok && json.data?.items) {
          setProvinces(json.data.items);
        }
      })
      .catch(() => {});
  }, [showBuilder, provinces.length]);

  useEffect(() => {
    const matched = provinces.find((p) => normUnit(p.name) === normUnit(province));
    if (!matched) {
      setDistricts([]);
      return;
    }
    fetch(`/api/geo/vn?provinceCode=${matched.code}`)
      .then((r) => r.json())
      .then((json: { ok: boolean; data?: { items: GeoUnit[] } }) => {
        if (json.ok && json.data?.items) {
          setDistricts(json.data.items);
        }
      })
      .catch(() => setDistricts([]));
  }, [province, provinces]);

  useEffect(() => {
    const matchedDist = districts.find(
      (d) => normUnit(d.name) === normUnit(district),
    );
    if (matchedDist) {
      fetch(`/api/geo/vn?districtCode=${matchedDist.code}`)
        .then((r) => r.json())
        .then((json: { ok: boolean; data?: { items: GeoUnit[] } }) => {
          if (json.ok && json.data?.items) {
            setWards(json.data.items);
          }
        })
        .catch(() => setWards([]));
      return;
    }

    const matchedProv = provinces.find(
      (p) => normUnit(p.name) === normUnit(province),
    );
    if (matchedProv && !district) {
      fetch(`/api/geo/vn?provinceCode=${matchedProv.code}&level=wards`)
        .then((r) => r.json())
        .then((json: { ok: boolean; data?: { items: GeoUnit[] } }) => {
          if (json.ok && json.data?.items) {
            setWards(json.data.items);
          }
        })
        .catch(() => setWards([]));
      return;
    }

    setWards([]);
  }, [district, districts, province, provinces]);

  function composeAndEmit(
    nextStreet: string,
    nextWard: string,
    nextDistrict: string,
    nextProvince: string,
    coords: { lat: number; lng: number } | null = latLng,
  ) {
    const full = [nextStreet, nextWard, nextDistrict, nextProvince]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(", ");
    if (full) {
      onChange(full);
    }
    if (onGeoCapture) {
      onGeoCapture({
        lat: coords?.lat ?? 0,
        lng: coords?.lng ?? 0,
        province: nextProvince,
        district: nextDistrict,
        ward: nextWard,
        streetAddress: nextStreet,
      });
    }
  }

  function handleSelectSaved(addr: UserAddressItem) {
    setSelectedId(addr.id);
    setGeoWarning(null);
    setMapsUrl(
      addr.lat && addr.lng
        ? `https://www.google.com/maps?q=${addr.lat},${addr.lng}`
        : null,
    );
    setProvince(addr.province);
    setDistrict(addr.district);
    setWard(addr.ward);
    setStreetAddress(addr.streetAddress);
    onChange(addr.fullAddress);
    onSelectSavedAddress?.(addr);
  }

  function handleUseCurrentLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoWarning("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }
    setLocating(true);
    setGeoWarning(null);
    setShowBuilder(true);
    setSelectedId(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLatLng({ lat, lng });
        try {
          const res = await fetch(
            `/api/geo/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
          );
          const json = (await res.json()) as {
            ok: boolean;
            data?: {
              streetAddress: string;
              ward: string;
              district: string;
              province: string;
              fullAddress: string;
              googleMapsUrl: string;
            };
            error?: { message: string };
          };
          if (!res.ok || !json.ok || !json.data) {
            setMapsUrl(`https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`);
            setGeoWarning(
              json.error?.message ||
                "Đã lấy tọa độ nhưng chưa đọc được tên đường. Hãy chọn Tỉnh/Quận & nhập số nhà bên dưới.",
            );
            return;
          }

          setProvince(json.data.province);
          setDistrict(json.data.district);
          setWard(json.data.ward);
          setStreetAddress(json.data.streetAddress);
          setMapsUrl(json.data.googleMapsUrl);
          setGeoWarning(
            "GPS có thể lệch 20–50m. Hãy kiểm tra và chỉnh lại Số nhà / Đường bên dưới nếu cần.",
          );
          composeAndEmit(
            json.data.streetAddress,
            json.data.ward,
            json.data.district,
            json.data.province,
            { lat, lng },
          );
        } catch {
          setGeoWarning("Lỗi kết nối dịch vụ bản đồ khi đọc vị trí.");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setGeoWarning(
          "Không truy cập được vị trí (trình duyệt từ chối hoặc chưa bật GPS). Quý khách có thể chọn Tỉnh/Quận bên dưới.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const inputCls = isDark
    ? "w-full px-3 py-2 text-xs rounded-lg border border-white/15 bg-[#131314] text-white placeholder:text-[#9AA0A6] focus:border-white/35 outline-none"
    : "w-full px-3 py-2 text-xs rounded border border-outline-variant/60 bg-surface-container-lowest text-on-surface focus:border-primary outline-none";

  const chipDefaultCls = isDark
    ? "border-white/15 bg-[#131314] text-[#C4C7C5] hover:border-white/35"
    : "border-outline-variant/70 bg-surface-container-lowest text-primary hover:border-primary";

  const chipActiveCls = isDark
    ? "border-[#E5C17B] bg-[#E5C17B]/15 text-[#E5C17B]"
    : "border-primary bg-primary text-surface-bright";

  const uniquePhones = Array.from(
    new Set(addresses.map((a) => a.phone.trim()).filter(Boolean)),
  );

  return (
    <div className="space-y-2.5">
      {/* Saved Address Book Chips (includes phone & address pairing) */}
      {addresses.length > 0 && (
        <div className="space-y-1.5">
          <p
            className={`text-[11px] font-medium ${
              isDark ? "text-[#9AA0A6]" : "text-on-surface-variant"
            }`}
          >
            Chọn nhanh Địa chỉ &amp; SĐT đã lưu:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {addresses.map((addr) => {
              const active =
                selectedId === addr.id ||
                (value.trim() !== "" &&
                  value.trim().toLowerCase() === addr.fullAddress.trim().toLowerCase());
              return (
                <button
                  key={addr.id}
                  type="button"
                  onClick={() => handleSelectSaved(addr)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer max-w-[260px] ${
                    active ? chipActiveCls : chipDefaultCls
                  }`}
                  title={`${addr.recipientName}${addr.phone ? ` (${addr.phone})` : ""} — ${addr.fullAddress}`}
                >
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {addr.label}
                    {addr.fullAddress ? ` · ${addr.fullAddress}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Phone Pills when multiple phones exist */}
      {onSelectPhone && uniquePhones.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-[11px] font-medium ${
              isDark ? "text-[#9AA0A6]" : "text-on-surface-variant"
            }`}
          >
            SĐT đã dùng:
          </span>
          {uniquePhones.map((ph) => {
            const active = currentPhone?.trim() === ph;
            return (
              <button
                key={ph}
                type="button"
                onClick={() => onSelectPhone(ph)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono transition-colors cursor-pointer ${
                  active ? chipActiveCls : chipDefaultCls
                }`}
              >
                <Phone className="w-2.5 h-2.5 shrink-0" />
                <span>{ph}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Action Bar: GPS Location & Manual District Picker Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
            isDark
              ? "border-white/20 bg-white/8 hover:bg-white/15 text-white"
              : "border-outline-variant/80 bg-surface-container-low hover:border-primary text-primary"
          }`}
        >
          <LocateFixed className={`w-3.5 h-3.5 ${locating ? "animate-spin" : ""}`} />
          <span>{locating ? "Đang xác định vị trí..." : "Lấy vị trí hiện tại (GPS)"}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
            isDark
              ? "border-white/15 text-[#C4C7C5] hover:text-white"
              : "border-outline-variant/60 text-on-surface-variant hover:text-primary"
          }`}
        >
          <PencilLine className="w-3.5 h-3.5" />
          <span>
            {showBuilder ? "Ẩn chọn Tỉnh / Quận / Số nhà" : "Chọn Tỉnh / Quận & sửa số nhà"}
          </span>
        </button>
      </div>

      {geoWarning && (
        <div
          className={`p-2.5 rounded text-[11px] space-y-1 ${
            isDark
              ? "bg-amber-950/50 border border-amber-400/30 text-amber-200"
              : "bg-surface-container-low border border-secondary/40 text-primary"
          }`}
        >
          <p>{geoWarning}</p>
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium inline-block"
            >
              Mở ghim tọa độ trên Google Maps →
            </a>
          )}
        </div>
      )}

      {/* Structured Province -> District -> Ward + Editable House Number */}
      {showBuilder && (
        <div
          className={`p-3 rounded-lg border space-y-2.5 ${
            isDark
              ? "border-white/12 bg-white/4"
              : "border-outline-variant/50 bg-surface-container-low/60"
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label
                className={`block text-[10px] mb-1 ${
                  isDark ? "text-[#9AA0A6]" : "text-outline"
                }`}
              >
                Tỉnh / Thành phố
              </label>
              <select
                value={province}
                onChange={(e) => {
                  const nextP = e.target.value;
                  setProvince(nextP);
                  setDistrict("");
                  setWard("");
                  composeAndEmit(streetAddress, "", "", nextP);
                }}
                className={inputCls}
              >
                <option value="">-- Chọn Tỉnh / Thành phố --</option>
                {province &&
                  !provinces.some((p) => p.name === province) && (
                    <option value={province}>{province}</option>
                  )}
                {provinces.map((p) => (
                  <option key={p.code} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                className={`block text-[10px] mb-1 ${
                  isDark ? "text-[#9AA0A6]" : "text-outline"
                }`}
              >
                Quận / Huyện
              </label>
              {districts.length > 0 ? (
                <select
                  value={district}
                  onChange={(e) => {
                    const nextD = e.target.value;
                    setDistrict(nextD);
                    setWard("");
                    composeAndEmit(streetAddress, "", nextD, province);
                  }}
                  className={inputCls}
                >
                  <option value="">-- Chọn Quận / Huyện --</option>
                  {district &&
                    !districts.some((d) => d.name === district) && (
                      <option value={district}>{district}</option>
                    )}
                  {districts.map((d) => (
                    <option key={d.code} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={district}
                  onChange={(e) => {
                    const nextD = e.target.value;
                    setDistrict(nextD);
                    composeAndEmit(streetAddress, ward, nextD, province);
                  }}
                  placeholder="Nhập Quận / Huyện..."
                  className={inputCls}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label
                className={`block text-[10px] mb-1 ${
                  isDark ? "text-[#9AA0A6]" : "text-outline"
                }`}
              >
                Phường / Xã
              </label>
              {wards.length > 0 ? (
                <select
                  value={ward}
                  onChange={(e) => {
                    const nextW = e.target.value;
                    setWard(nextW);
                    composeAndEmit(streetAddress, nextW, district, province);
                  }}
                  className={inputCls}
                >
                  <option value="">-- Chọn Phường / Xã --</option>
                  {ward &&
                    !wards.some((w) => w.name === ward) && (
                      <option value={ward}>{ward}</option>
                    )}
                  {wards.map((w) => (
                    <option key={w.code} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={ward}
                  onChange={(e) => {
                    const nextW = e.target.value;
                    setWard(nextW);
                    composeAndEmit(streetAddress, nextW, district, province);
                  }}
                  placeholder="Nhập Phường / Xã..."
                  className={inputCls}
                />
              )}
            </div>

            <div>
              <label
                className={`block text-[10px] mb-1 ${
                  isDark ? "text-[#9AA0A6]" : "text-outline"
                }`}
              >
                Số nhà, ngõ, tên đường (chỉnh sửa trực tiếp)
              </label>
              <input
                value={streetAddress}
                onChange={(e) => {
                  const nextS = e.target.value;
                  setStreetAddress(nextS);
                  composeAndEmit(nextS, ward, district, province);
                }}
                placeholder="Ví dụ: Số 24 ngõ 8 Phố Huế"
                className={inputCls}
              />
            </div>
          </div>
        </div>
      )}

      {/* Final Editable Full Address */}
      <div>
        <input
          required
          value={value}
          onChange={(e) => {
            setSelectedId(null);
            onChange(e.target.value);
          }}
          placeholder="Địa chỉ giao hàng chi tiết (số nhà, phường/xã, quận/huyện, tỉnh/TP) *"
          className={inputCls}
        />
      </div>

      {/* Optional Save to Address Book when logged in */}
      {canSaveToBook && onSaveToBookChange && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <label
            className={`inline-flex items-center gap-1.5 text-[11px] cursor-pointer ${
              isDark ? "text-[#C4C7C5]" : "text-on-surface-variant"
            }`}
          >
            <input
              type="checkbox"
              checked={saveToBookChecked}
              onChange={(e) => onSaveToBookChange(e.target.checked)}
            />
            <span>Lưu địa chỉ này vào Sổ địa chỉ</span>
          </label>
          {saveToBookChecked && onSaveLabelChange && (
            <input
              value={saveLabel}
              onChange={(e) => onSaveLabelChange(e.target.value)}
              placeholder="Nhãn (vd: Cơ quan)"
              className={`px-2 py-1 text-[11px] rounded border w-32 ${
                isDark
                  ? "border-white/15 bg-[#131314] text-white"
                  : "border-outline-variant/60 bg-surface-container-lowest"
              }`}
            />
          )}
        </div>
      )}
    </div>
  );
}
