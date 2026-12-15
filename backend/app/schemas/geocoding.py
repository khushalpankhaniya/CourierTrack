from pydantic import BaseModel, ConfigDict, Field, field_validator


class AddressGeocodeRequest(BaseModel):
    address: str = Field(min_length=1, max_length=1000)

    @field_validator("address")
    @classmethod
    def normalize_address(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Address cannot be blank.")
        return normalized


class ReverseGeocodeRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class GeocodeResponse(BaseModel):
    latitude: float
    longitude: float
    formatted_address: str
    address_components: dict[str, str]


class ReverseGeocodeResponse(BaseModel):
    formatted_address: str
    address_components: dict[str, str]
