import math
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings

_ADDRESS_COMPONENT_KEYS = (
    "name",
    "house_number",
    "street",
    "suburb",
    "district",
    "city",
    "state",
    "postcode",
    "country",
    "country_code",
)


class GeocodingError(Exception):
    code = "GEOCODING_UNAVAILABLE"
    status_code = 502
    public_message = "Address lookup is temporarily unavailable. Try again or create the parcel without coordinates."


class GeocodingNotConfiguredError(GeocodingError):
    code = "GEOCODING_NOT_CONFIGURED"
    status_code = 503
    public_message = "Address lookup is not configured. You can still create a parcel without coordinates."


class GeocodingNoResultError(GeocodingError):
    code = "GEOCODING_NO_RESULT"
    status_code = 404
    public_message = "No location was found. Check the address or create the parcel without coordinates."


class GeocodingTimeoutError(GeocodingError):
    code = "GEOCODING_TIMEOUT"
    status_code = 504
    public_message = "Address lookup timed out. Try again or create the parcel without coordinates."


class GeocodingRateLimitedError(GeocodingError):
    code = "RATE_LIMITED"
    status_code = 429
    public_message = "Address lookup is temporarily rate-limited. Try again shortly or create the parcel without coordinates."


@dataclass(frozen=True)
class GeocodedLocation:
    latitude: float
    longitude: float
    formatted_address: str
    address_components: dict[str, str]


def _api_key() -> str:
    key = (settings.geoapify_api_key or "").strip()
    if not key or key.lower().startswith(("your_", "replace-with")):
        raise GeocodingNotConfiguredError
    return key


def _fetch_payload(url: str, params: dict[str, str]) -> dict[str, Any]:
    try:
        response = httpx.get(url, params=params, timeout=httpx.Timeout(8.0, connect=3.0))
        response.raise_for_status()
    except httpx.TimeoutException:
        raise GeocodingTimeoutError from None
    except httpx.HTTPStatusError as error:
        if error.response.status_code == 429:
            raise GeocodingRateLimitedError from None
        raise GeocodingError from None
    except httpx.RequestError:
        raise GeocodingError from None

    try:
        payload: Any = response.json()
    except ValueError:
        raise GeocodingError from None
    if not isinstance(payload, dict):
        raise GeocodingError
    return payload


def _properties(payload: dict[str, Any]) -> dict[str, Any]:
    features = payload.get("features")
    if not isinstance(features, list) or not features:
        raise GeocodingNoResultError
    feature = features[0]
    if not isinstance(feature, dict):
        raise GeocodingError
    properties = feature.get("properties")
    if not isinstance(properties, dict):
        raise GeocodingError
    return properties


def _location(properties: dict[str, Any]) -> GeocodedLocation:
    try:
        latitude = float(properties["lat"])
        longitude = float(properties["lon"])
    except (KeyError, TypeError, ValueError) as error:
        raise GeocodingError from error
    if (
        not math.isfinite(latitude)
        or not math.isfinite(longitude)
        or not -90 <= latitude <= 90
        or not -180 <= longitude <= 180
    ):
        raise GeocodingError

    formatted_address = properties.get("formatted")
    if not isinstance(formatted_address, str) or not formatted_address.strip():
        raise GeocodingError
    components: dict[str, str] = {}
    for key in _ADDRESS_COMPONENT_KEYS:
        property_key = "housenumber" if key == "house_number" else key
        value = properties.get(property_key)
        if isinstance(value, (str, int, float)):
            components[key] = str(value)
    return GeocodedLocation(
        latitude=latitude,
        longitude=longitude,
        formatted_address=formatted_address.strip(),
        address_components=components,
    )


def geocode_address(address: str) -> GeocodedLocation:
    payload = _fetch_payload(
        settings.geoapify_geocoding_url,
        {"text": address, "apiKey": _api_key(), "limit": "1"},
    )
    return _location(_properties(payload))


def reverse_geocode(latitude: float, longitude: float) -> GeocodedLocation:
    payload = _fetch_payload(
        settings.geoapify_reverse_geocoding_url,
        {
            "lat": str(latitude),
            "lon": str(longitude),
            "apiKey": _api_key(),
            "limit": "1",
        },
    )
    return _location(_properties(payload))
