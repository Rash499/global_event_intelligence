"""Composition router for alert API groups."""

from __future__ import annotations

from fastapi import APIRouter

from .channels import router as channels_router
from .preferences import router as preferences_router
from .listing import router as listing_router
from .lifecycle import router as lifecycle_router
from .rules import router as rules_router
from .diagnostics import router as diagnostics_router

router = APIRouter(tags=["intelligence"])
router.include_router(channels_router)
router.include_router(preferences_router)
router.include_router(listing_router)
router.include_router(lifecycle_router)
router.include_router(rules_router)
router.include_router(diagnostics_router)
