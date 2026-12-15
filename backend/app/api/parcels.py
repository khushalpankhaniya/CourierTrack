from datetime import datetime
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session as DbSession

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import require_admin
from app.models.enums import ParcelStatus, UserRole, UserStatus
from app.models.parcel_events import ParcelEvent
from app.models.parcels import Parcel
from app.models.users import User
from app.schemas.geocoding import (
    AddressGeocodeRequest,
    GeocodeResponse,
    ReverseGeocodeRequest,
    ReverseGeocodeResponse,
)
from app.schemas.parcels import (
    ParcelCreate,
    ParcelDetail,
    ParcelEventRead,
    ParcelFilterOptions,
    ParcelListItem,
    ParcelListResponse,
    ParcelRiderOption,
    ParcelSummary,
)
from app.services.geocoding import (
    GeocodingError,
    geocode_address,
    reverse_geocode,
)
from app.services.pricing import calculate_price_paise
from app.services.tracking_id import new_tracking_token, next_tracking_id

router = APIRouter(prefix="/parcels", tags=["parcels"])


def _geocoding_http_error(error: GeocodingError) -> HTTPException:
    return HTTPException(
        status_code=error.status_code,
        detail={"code": error.code, "message": error.public_message},
    )


@router.post(
    "/geocode",
    response_model=GeocodeResponse,
    dependencies=[Depends(require_admin)],
)
def geocode_parcel_address(data: AddressGeocodeRequest) -> GeocodeResponse:
    """Find a candidate location for an address without creating a parcel."""
    try:
        location = geocode_address(data.address)
    except GeocodingError as error:
        raise _geocoding_http_error(error) from None
    return GeocodeResponse(
        latitude=location.latitude,
        longitude=location.longitude,
        formatted_address=location.formatted_address,
        address_components=location.address_components,
    )


@router.post(
    "/reverse-geocode",
    response_model=ReverseGeocodeResponse,
    dependencies=[Depends(require_admin)],
)
def reverse_geocode_parcel_location(data: ReverseGeocodeRequest) -> ReverseGeocodeResponse:
    """Resolve a selected coordinate into a readable address."""
    try:
        location = reverse_geocode(data.latitude, data.longitude)
    except GeocodingError as error:
        raise _geocoding_http_error(error) from None
    return ReverseGeocodeResponse(
        formatted_address=location.formatted_address,
        address_components=location.address_components,
    )


def _event_reads(db: DbSession, parcel_id: int) -> list[ParcelEventRead]:
    rows = db.execute(
        select(ParcelEvent, User.name)
        .outerjoin(User, User.id == ParcelEvent.user_id)
        .where(ParcelEvent.parcel_id == parcel_id)
        .order_by(ParcelEvent.created_at, ParcelEvent.id)
    )
    return [
        ParcelEventRead(
            id=event.id,
            from_status=event.from_status,
            to_status=event.to_status,
            rider_id=event.rider_id,
            reason=event.reason,
            user_id=event.user_id,
            actor_name=actor_name,
            note=event.note,
            created_at=event.created_at,
        )
        for event, actor_name in rows
    ]


def _detail(parcel: Parcel, db: DbSession) -> ParcelDetail:
    tracking_base_url = (settings.frontend_public_url or settings.frontend_origin).rstrip("/")
    return ParcelDetail(
        id=parcel.id,
        tracking_id=parcel.tracking_id,
        tracking_url=f"{tracking_base_url}/tracking/{quote(parcel.tracking_token, safe='')}",
        sender_name=parcel.sender_name,
        sender_phone=parcel.sender_phone,
        receiver_name=parcel.receiver_name,
        receiver_phone=parcel.receiver_phone,
        address=parcel.address,
        rider_name=parcel.rider.name if parcel.rider else None,
        dest_lat=parcel.dest_lat,
        dest_lng=parcel.dest_lng,
        weight_kg=parcel.weight_kg,
        price_paise=parcel.price_paise,
        status=parcel.status,
        rider_id=parcel.rider_id,
        run_id=parcel.run_id,
        stop_order=parcel.stop_order,
        created_at=parcel.created_at,
        events=_event_reads(db, parcel.id),
    )


@router.get(
    "/summary",
    response_model=ParcelSummary,
    dependencies=[Depends(require_admin)],
)
def parcel_summary(
    db: Annotated[DbSession, Depends(get_db)],
) -> ParcelSummary:
    """Return accurate dashboard totals without fetching parcel rows."""
    counts = dict(
        db.execute(
            select(Parcel.status, func.count(Parcel.id)).group_by(Parcel.status)
        ).all()
    )
    total = sum(counts.values())
    return ParcelSummary(
        total=total,
        in_progress=sum(
            counts.get(parcel_status, 0)
            for parcel_status in (ParcelStatus.CREATED, ParcelStatus.ASSIGNED, ParcelStatus.OUT_FOR_DELIVERY)
        ),
        delivered=counts.get(ParcelStatus.DELIVERED, 0),
        needs_attention=counts.get(ParcelStatus.FAILED, 0),
        by_status={parcel_status: counts.get(parcel_status, 0) for parcel_status in ParcelStatus},
    )


@router.get(
    "/filter-options",
    response_model=ParcelFilterOptions,
    dependencies=[Depends(require_admin)],
)
def parcel_filter_options(
    db: Annotated[DbSession, Depends(get_db)],
) -> ParcelFilterOptions:
    """Provide active rider names for the parcels list's rider filter."""
    riders = db.scalars(
        select(User)
        .where(User.role == UserRole.RIDER, User.status == UserStatus.ACTIVE)
        .order_by(User.name, User.id)
    ).all()
    return ParcelFilterOptions(
        riders=[ParcelRiderOption(id=rider.id, name=rider.name) for rider in riders]
    )


@router.post("", response_model=ParcelDetail, status_code=status.HTTP_201_CREATED)
def create_parcel(
    data: ParcelCreate,
    admin: Annotated[User, Depends(require_admin)],
    db: Annotated[DbSession, Depends(get_db)],
) -> ParcelDetail:
    """Create a parcel with its price, private tracking secret, and initial event."""
    parcel = Parcel(
        tracking_id=next_tracking_id(db),
        tracking_token=new_tracking_token(),
        sender_name=data.sender_name.strip(),
        sender_phone=data.sender_phone,
        receiver_name=data.receiver_name.strip(),
        receiver_phone=data.receiver_phone,
        address=data.address.strip(),
        dest_lat=data.dest_lat,
        dest_lng=data.dest_lng,
        weight_kg=data.weight_kg,
        price_paise=calculate_price_paise(data.weight_kg),
        status=ParcelStatus.CREATED,
        created_by=admin.id,
    )
    db.add(parcel)
    db.flush()
    db.add(
        ParcelEvent(
            parcel_id=parcel.id,
            from_status=None,
            to_status=ParcelStatus.CREATED,
            user_id=admin.id,
        )
    )
    db.commit()
    db.refresh(parcel)
    return _detail(parcel, db)


@router.get(
    "",
    response_model=ParcelListResponse,
    dependencies=[Depends(require_admin)],
)
def list_parcels(
    db: Annotated[DbSession, Depends(get_db)],
    status_filter: Annotated[ParcelStatus | None, Query(alias="status")] = None,
    rider_id: int | None = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    created_from: datetime | None = None,
    created_before: datetime | None = None,
) -> ParcelListResponse:
    """Search and paginate parcels for administrators."""
    filters = []
    if status_filter is not None:
        filters.append(Parcel.status == status_filter)
    if rider_id is not None:
        filters.append(Parcel.rider_id == rider_id)
    if created_from is not None:
        if created_from.tzinfo is None or created_from.utcoffset() is None:
            raise HTTPException(status_code=422, detail="created_from must include a timezone.")
        filters.append(Parcel.created_at >= created_from)
    if created_before is not None:
        if created_before.tzinfo is None or created_before.utcoffset() is None:
            raise HTTPException(status_code=422, detail="created_before must include a timezone.")
        filters.append(Parcel.created_at < created_before)
    if created_from is not None and created_before is not None and created_before <= created_from:
        raise HTTPException(status_code=422, detail="created_before must be later than created_from.")
    if q and q.strip():
        search = f"%{q.strip()}%"
        filters.append(or_(Parcel.tracking_id.ilike(search), Parcel.receiver_name.ilike(search)))

    total = db.scalar(select(func.count(Parcel.id)).where(*filters)) or 0
    parcel_rows = db.execute(
        select(Parcel, User.name)
        .outerjoin(User, User.id == Parcel.rider_id)
        .where(*filters)
        .order_by(Parcel.created_at.desc(), Parcel.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return ParcelListResponse(
        items=[
            ParcelListItem(
                id=parcel.id,
                tracking_id=parcel.tracking_id,
                receiver_name=parcel.receiver_name,
                receiver_phone=parcel.receiver_phone,
                address=parcel.address,
                weight_kg=parcel.weight_kg,
                price_paise=parcel.price_paise,
                status=parcel.status,
                rider_id=parcel.rider_id,
                rider_name=rider_name,
                created_at=parcel.created_at,
            )
            for parcel, rider_name in parcel_rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{parcel_id}/events",
    response_model=list[ParcelEventRead],
    dependencies=[Depends(require_admin)],
)
def parcel_events(
    parcel_id: int,
    db: Annotated[DbSession, Depends(get_db)],
) -> list[ParcelEventRead]:
    """Return the immutable history for one parcel in chronological order."""
    if db.get(Parcel, parcel_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parcel not found.")
    return _event_reads(db, parcel_id)


@router.get(
    "/{parcel_id}",
    response_model=ParcelDetail,
    dependencies=[Depends(require_admin)],
)
def get_parcel(
    parcel_id: int,
    db: Annotated[DbSession, Depends(get_db)],
) -> ParcelDetail:
    """Return parcel details and history to the administrator workspace."""
    parcel = db.get(Parcel, parcel_id)
    if parcel is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parcel not found.")
    return _detail(parcel, db)
