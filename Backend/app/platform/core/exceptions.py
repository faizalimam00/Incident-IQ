"""Application error hierarchy + standardized JSON error envelope."""
from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Base application error rendered as a standardized envelope."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "error",
        status_code: int = status.HTTP_400_BAD_REQUEST,
        details: dict[str, Any] | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details or {}

    # Convenience constructors ------------------------------------------------
    @classmethod
    def unauthorized(cls, message="Authentication required", **kw):
        return cls(message, code="unauthorized", status_code=401, details=kw or None)

    @classmethod
    def forbidden(cls, message="You do not have permission to do that", **kw):
        return cls(message, code="forbidden", status_code=403, details=kw or None)

    @classmethod
    def not_found(cls, message="Resource not found", **kw):
        return cls(message, code="not_found", status_code=404, details=kw or None)

    @classmethod
    def conflict(cls, message="Resource already exists", **kw):
        return cls(message, code="conflict", status_code=409, details=kw or None)

    @classmethod
    def locked(cls, message="Account temporarily locked", **kw):
        return cls(message, code="locked", status_code=423, details=kw or None)

    @classmethod
    def validation(cls, message="Validation failed", **kw):
        return cls(message, code="validation_error", status_code=422, details=kw or None)


def _envelope(request: Request, code: str, message: str, details: dict | None):
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
            "request_id": getattr(request.state, "request_id", None),
        }
    }


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request: Request, exc: AppError):
        return JSONResponse(
            status_code=exc.status_code,
            content=_envelope(request, exc.code, exc.message, exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=422,
            content=_envelope(request, "validation_error", "Validation failed", {"errors": exc.errors()}),
        )
