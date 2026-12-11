"""Public compatibility exports and router for the alerts API."""

from .channels import get_web_push_public_key, list_alert_channels, save_alert_channel, test_alert_channel
from .preferences import get_alert_preferences, update_alert_preferences
from .listing import alerts
from .lifecycle import assign_alert, mute_alert_rule, snooze_alert, update_alert_status
from .rules import alert_rules, create_alert_rule, delete_alert_rule, patch_alert_rule, preview_alert_rule
from .diagnostics import alert_diagnostics, explain_alert_decision
from .common import AlertRuleRequest, _CHANNEL_SECRET_MASK, _channel_secret_key, _iso
from .router import router

__all__ = [
    "router",
    "AlertRuleRequest",
    "_CHANNEL_SECRET_MASK",
    "_channel_secret_key",
    "_iso",
    "alert_diagnostics",
    "alert_rules",
    "alerts",
    "assign_alert",
    "create_alert_rule",
    "delete_alert_rule",
    "explain_alert_decision",
    "get_alert_preferences",
    "get_web_push_public_key",
    "list_alert_channels",
    "mute_alert_rule",
    "patch_alert_rule",
    "preview_alert_rule",
    "save_alert_channel",
    "snooze_alert",
    "test_alert_channel",
    "update_alert_preferences",
    "update_alert_status",
]
