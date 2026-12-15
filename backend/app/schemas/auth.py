from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import UserRole


class CodeRequest(BaseModel):
    """Validated request body for requesting an email sign-in code."""

    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        """Normalize before validation so requests match canonical stored addresses."""
        return value.strip().lower() if isinstance(value, str) else value


class CodeVerifyRequest(CodeRequest):
    """Sign-in request with exactly six numeric code digits."""

    code: str = Field(pattern=r"^[0-9]{6}$")


class MessageResponse(BaseModel):
    message: str


class UserRead(BaseModel):
    """Minimal user profile returned after login and by GET /me."""

    id: int
    name: str
    email: EmailStr
    role: UserRole
