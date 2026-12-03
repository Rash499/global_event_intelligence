from fastapi import APIRouter

from .ai import router as ai_router
from .auth import router as auth_router
from .countries import router as countries_router
from .evaluation import router as evaluation_router
from .events import router as events_router
from .health import router as health_router
from .historical import router as historical_router
from .ingestion import router as ingestion_router
from .interactions import router as interactions_router
from .intelligence import router as intelligence_router
from .cases import router as cases_router
from .claims import router as claims_router
from .platform import router as platform_router
from .realtime import router as realtime_router
from .situations import router as situations_router
from .statistics import router as statistics_router


router = APIRouter()

router.include_router(auth_router)
router.include_router(health_router)
router.include_router(historical_router)
router.include_router(events_router)
router.include_router(countries_router)
router.include_router(statistics_router)
router.include_router(ingestion_router)
router.include_router(interactions_router)
router.include_router(ai_router)
router.include_router(intelligence_router)
router.include_router(evaluation_router)
router.include_router(realtime_router)
router.include_router(situations_router)
router.include_router(claims_router)
router.include_router(cases_router)
router.include_router(platform_router)
