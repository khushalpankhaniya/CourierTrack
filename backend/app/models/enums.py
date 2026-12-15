from enum import Enum
from typing import TypeVar

EnumType = TypeVar("EnumType", bound=Enum)


def enum_values(enum_class: type[EnumType]) -> list[str]:
    return [member.value for member in enum_class]


class UserRole(str, Enum):
    """Authorization category; independent from whether the account is active."""

    ADMIN = "admin"
    RIDER = "rider"


class UserStatus(str, Enum):
    """Account lifecycle state used to allow or block authentication."""

    INVITED = "invited"
    ACTIVE = "active"
    DEACTIVATED = "deactivated"


class ParcelStatus(str, Enum):
    CREATED = "created"
    ASSIGNED = "assigned"
    OUT_FOR_DELIVERY = "out_for_delivery"
    DELIVERED = "delivered"
    FAILED = "failed"
    RETURNED = "returned"
    CANCELLED = "cancelled"


class FailureReason(str, Enum):
    NOT_AVAILABLE = "not_available"
    WRONG_ADDRESS = "wrong_address"
    REFUSED = "refused"
    PHONE_UNREACHABLE = "phone_unreachable"
    OTHER = "other"
