from fastapi import APIRouter

from app.api.auth import me_router
from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.api.parcels import router as parcels_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(me_router)
api_router.include_router(health_router)
api_router.include_router(parcels_router)
