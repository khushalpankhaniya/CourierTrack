import axios from "axios";
import { apiClient } from "./client";
import type { ParcelStatus } from "../theme";

export interface ParcelListItem {
  id: number;
  tracking_id: string;
  receiver_name: string;
  receiver_phone: string;
  address: string;
  weight_kg: string;
  price_paise: number;
  status: ParcelStatus;
  rider_id: number | null;
  rider_name: string | null;
  created_at: string;
}

export interface ParcelEvent {
  id: number;
  from_status: ParcelStatus | null;
  to_status: ParcelStatus;
  rider_id: number | null;
  reason: string | null;
  user_id: number | null;
  actor_name: string | null;
  note: string | null;
  created_at: string;
}

export interface ParcelDetail extends ParcelListItem {
  sender_name: string;
  sender_phone: string;
  address: string;
  dest_lat: number | null;
  dest_lng: number | null;
  tracking_url: string;
  run_id: number | null;
  stop_order: number | null;
  events: ParcelEvent[];
}

export interface ParcelCreateInput {
  sender_name: string;
  sender_phone: string;
  receiver_name: string;
  receiver_phone: string;
  address: string;
  dest_lat: number | null;
  dest_lng: number | null;
  weight_kg: string;
}

export const parcelCreateFieldNames = [
  "sender_name",
  "sender_phone",
  "receiver_name",
  "receiver_phone",
  "address",
  "weight_kg",
] as const;

export type ParcelCreateField = (typeof parcelCreateFieldNames)[number];

export function isParcelCreateField(value: unknown): value is ParcelCreateField {
  return parcelCreateFieldNames.some((field) => field === value);
}

export interface GeocodedLocation {
  latitude: number;
  longitude: number;
  formatted_address: string;
  address_components: Record<string, string>;
}

export interface ReverseGeocodedAddress {
  formatted_address: string;
  address_components: Record<string, string>;
}

export interface ParcelListResult {
  items: ParcelListItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ParcelSummary {
  total: number;
  in_progress: number;
  delivered: number;
  needs_attention: number;
  by_status: Record<ParcelStatus, number>;
}

export interface ParcelFilterOptions {
  riders: { id: number; name: string }[];
}

export async function getParcels(params: {
  q?: string;
  status?: ParcelStatus | "";
  rider_id?: number;
  limit?: number;
  offset?: number;
  created_from?: string;
  created_before?: string;
}): Promise<ParcelListResult> {
  const { data } = await apiClient.get<ParcelListResult>("/parcels", {
    params: {
      ...params,
      status: params.status || undefined,
      q: params.q?.trim() || undefined,
    },
  });
  return data;
}

export async function getParcelSummary(): Promise<ParcelSummary> {
  const { data } = await apiClient.get<ParcelSummary>("/parcels/summary");
  return data;
}

export async function getParcelFilterOptions(): Promise<ParcelFilterOptions> {
  const { data } = await apiClient.get<ParcelFilterOptions>("/parcels/filter-options");
  return data;
}

export async function createParcel(
  parcel: ParcelCreateInput,
): Promise<ParcelDetail> {
  const { data } = await apiClient.post<ParcelDetail>("/parcels", parcel);
  return data;
}

export async function geocodeAddress(address: string): Promise<GeocodedLocation> {
  const { data } = await apiClient.post<GeocodedLocation>("/parcels/geocode", { address });
  return data;
}

export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<ReverseGeocodedAddress> {
  const { data } = await apiClient.post<ReverseGeocodedAddress>(
    "/parcels/reverse-geocode",
    { latitude, longitude },
  );
  return data;
}

export async function getParcel(id: number): Promise<ParcelDetail> {
  const { data } = await apiClient.get<ParcelDetail>(`/parcels/${id}`);
  return data;
}

function cleanValidationMessage(message: string): string {
  return message.replace(/^Value error,\s*/i, "");
}

export function getParcelErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (
      typeof detail === "object" &&
      detail !== null &&
      "message" in detail &&
      typeof detail.message === "string"
    ) {
      return detail.message;
    }
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item: unknown) =>
          typeof item === "object" &&
          item !== null &&
          "msg" in item &&
          typeof item.msg === "string"
            ? cleanValidationMessage(item.msg)
            : null,
        )
        .filter((message): message is string => message !== null);
      if (messages.length) return messages.join(" ");
    }
  }
  return fallback;
}

export function getParcelCreateFieldErrors(
  error: unknown,
): Partial<Record<ParcelCreateField, string>> {
  if (!axios.isAxiosError(error)) return {};
  const detail: unknown = error.response?.data?.detail;
  if (!Array.isArray(detail)) return {};

  const fieldErrors: Partial<Record<ParcelCreateField, string>> = {};
  for (const item of detail) {
    if (typeof item !== "object" || item === null || !("loc" in item) || !("msg" in item)) {
      continue;
    }
    const location = item.loc;
    const message = item.msg;
    if (!Array.isArray(location) || typeof message !== "string") continue;
    const field = location[location.length - 1];
    if (isParcelCreateField(field)) {
      fieldErrors[field] = cleanValidationMessage(message);
    }
  }
  return fieldErrors;
}

export function formatRupees(pricePaise: number): string {
  const rupees = pricePaise / 100;
  return `Rs ${Number.isInteger(rupees) ? rupees.toFixed(0) : rupees.toFixed(2)}`;
}
