"""Central router for intelligence APIs.

Route implementations live in focused modules under ``api.intelligence``.
"""

from __future__ import annotations

from pathlib import Path

# Expose adjacent focused route modules while keeping this public module path stable.
__path__ = [str(Path(__file__).with_suffix(""))]

from .intelligence.overview import router as overview_router, dashboard_router
from .intelligence.country_risk import router as country_risk_router
from .intelligence.convergence import router as convergence_router
from .intelligence.anomalies import router as anomalies_router
from .intelligence.entities import router as entities_router
from .intelligence.alerts import router as alerts_router
from .intelligence.saved_searches import router as saved_searches_router
from .intelligence.reports import router as reports_router
from .intelligence.map_events import router as map_events_router
from .intelligence.overview import intelligence_gaps, provider_history, providers, taxonomy, unified_search
from .intelligence.country_risk import countries_summary, country_risk
from .intelligence.convergence import convergence, spatial_convergence
from .intelligence.anomalies import anomalies, dismiss_anomaly
from .intelligence.entities import entity_detail, entity_graph, entity_list, set_relationship_verification
from .intelligence.alerts import (
    alert_diagnostics,
    alert_rules,
    alerts,
    assign_alert,
    create_alert_rule,
    delete_alert_rule,
    explain_alert_decision,
    get_alert_preferences,
    get_web_push_public_key,
    list_alert_channels,
    mute_alert_rule,
    patch_alert_rule,
    preview_alert_rule,
    save_alert_channel,
    snooze_alert,
    test_alert_channel,
    update_alert_preferences,
    update_alert_status,
)
from .intelligence.saved_searches import create_saved_search, delete_saved_search, saved_searches
from .intelligence.reports import export_report, generate_report, list_reports, system_status
from .intelligence.map_events import map_events
from .intelligence.common import AlertRuleRequest, RelationshipVerificationRequest, _channel_secret_key, _iso
from fastapi import APIRouter, Query
from .intelligence.overview import dashboard_overview as _dashboard_overview

router = APIRouter(prefix="/api", tags=["intelligence"])


# Preserve the historical module-level patch seam used by scheduler/tests.
def dashboard_overview(hours: int = Query(24, ge=1, le=168)):
    return _dashboard_overview(hours)


router.include_router(overview_router)
router.include_router(dashboard_router)
router.include_router(country_risk_router)
router.include_router(convergence_router)
router.include_router(anomalies_router)
router.include_router(entities_router)
router.include_router(alerts_router)
router.include_router(saved_searches_router)
router.include_router(reports_router)
router.include_router(map_events_router)
