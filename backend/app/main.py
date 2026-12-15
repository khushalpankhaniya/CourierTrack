from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.api.router import api_router
from app.core.config import settings

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def require_frontend_origin(
    request: Request,
    call_next: RequestResponseEndpoint,
) -> Response:
    # CORS validates preflight requests; other writes must match the configured frontend origin.
    if (
        request.method not in {"GET", "OPTIONS"}
        and request.headers.get("origin") != settings.frontend_origin
    ):
        return JSONResponse(
            status_code=403,
            content={"detail": {"code": "FORBIDDEN", "message": "Origin not allowed."}},
        )
    return await call_next(request)

app.include_router(api_router)
