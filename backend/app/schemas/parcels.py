from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import FailureReason, ParcelStatus


class ParcelCreate(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    sender_name: str = Field(min_length=1, max_length=100)
    sender_phone: str = Field(min_length=10, max_length=15)
    receiver_name: str = Field(min_length=1, max_length=100)
    receiver_phone: str = Field(min_length=10, max_length=15)
    address: str = Field(min_length=1, max_length=1000)
    dest_lat: float | None = Field(default=None, ge=-90, le=90)
    dest_lng: float | None = Field(default=None, ge=-180, le=180)
    weight_kg: Decimal = Field(gt=0, le=50, max_digits=8, decimal_places=3)

    @field_validator("sender_name", "receiver_name", "address")
    @classmethod
    def trim_required_text(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field cannot be blank.")
        return normalized

    @field_validator("sender_phone", "receiver_phone", mode="before")
    @classmethod
    def normalize_phone(cls, value: object) -> object:
        if isinstance(value, str):
            normalized = value.replace(" ", "")
            normalized = normalized.removeprefix("+91")
            return normalized
        return value

    @field_validator("sender_phone", "receiver_phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if len(value) != 10 or not value.isdigit() or value[0] not in "6789":
            raise ValueError("Phone must be a 10-digit number starting with 6, 7, 8, or 9.")
        return value

    @model_validator(mode="after")
    def validate_coordinate_pair(self) -> "ParcelCreate":
        if (self.dest_lat is None) != (self.dest_lng is None):
            raise ValueError("Provide both destination coordinates or leave both empty.")
        return self


class ParcelEventRead(BaseModel):
    id: int
    from_status: ParcelStatus | None
    to_status: ParcelStatus
    rider_id: int | None
    reason: FailureReason | None
    user_id: int | None
    actor_name: str | None
    note: str | None
    created_at: datetime


class ParcelListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tracking_id: str
    receiver_name: str
    receiver_phone: str
    address: str
    weight_kg: Decimal
    price_paise: int
    status: ParcelStatus
    rider_id: int | None
    rider_name: str | None
    created_at: datetime


class ParcelListResponse(BaseModel):
    items: list[ParcelListItem]
    total: int
    limit: int
    offset: int


class ParcelDetail(ParcelListItem):
    sender_name: str
    sender_phone: str
    dest_lat: float | None
    dest_lng: float | None
    tracking_url: str
    run_id: int | None
    stop_order: int | None
    events: list[ParcelEventRead]


class ParcelSummary(BaseModel):
    total: int
    in_progress: int
    delivered: int
    needs_attention: int
    by_status: dict[ParcelStatus, int]


class ParcelRiderOption(BaseModel):
    id: int
    name: str


class ParcelFilterOptions(BaseModel):
    riders: list[ParcelRiderOption]
