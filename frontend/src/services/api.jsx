import axios from "axios";

/** @typedef {import("./generatedApi").components["schemas"]["AlertRuleRequest"]} AlertRuleRequest */
import { getAuthToken, setAuthToken } from "./authSession.jsx";

/**
 * The API base URL is configuration, not a hardcoded localhost address. In
 * development Vite proxies /api to the FastAPI server (see vite.config.ts), so
 * relative URLs keep working inside the sandbox preview and behind any origin.
 * Set VITE_API_BASE_URL to point the app at a remote backend.
 */
const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || "").replace(/\/$/, "") || "";
const DEFAULT_TIMEOUT = Number(import.meta.env?.VITE_API_TIMEOUT_MS) || 30000;

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: DEFAULT_TIMEOUT,
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Dispatched when the stored session is rejected mid-use (expired or
 * revoked), so the auth provider can drop the dead session and return
 * the user to the signed-out state instead of leaving every panel in
 * a generic error state with a signed-in header. */
export const SESSION_EXPIRED_EVENT = "gei:session-expired";

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || "");
    // 401s from the auth endpoints themselves mean "wrong credentials"
    // or an expired-token probe at startup - not a mid-session expiry.
    if (status === 401 && !url.includes("/auth/") && getAuthToken()) {
      setAuthToken(null);
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

export const registerAccount = async (account) => {
  const response = await api.post("/auth/register", account);
  return response.data;
};

export const loginAccount = async (credentials) => {
  const response = await api.post("/auth/login", credentials);
  return response.data;
};

export const getCurrentAccount = async () => {
  const response = await api.get("/auth/me");
  return response.data;
};

export const logoutAccount = async () => {
  await api.post("/auth/logout");
};

export const getLatestEvents = async (limit = 300) => {
  const response = await api.get("/events/latest", {
    params: { limit },
  });
  return response.data;
};

export const getEventHistory = async (limit = 1000) => {
  const response = await api.get("/events/history", {
    params: { limit },
  });
  return response.data;
};

export const getCountryEvents = async (countryCode) => {
  const response = await api.get(`/countries/${countryCode}`);
  return response.data;
};

export const getEvent = async (eventId) => {
  const response = await api.get(`/events/${eventId}`);
  return response.data;
};

export const getEventImage = async (eventId) => {
  const response = await api.get(`/events/${eventId}/image`);
  return response.data;
};

export const getGlobalStatistics = async () => {
  const response = await api.get("/statistics/overview");
  return response.data;
};

// The backend runs one ingestion cycle at a time and answers overlapping
// POSTs with 409. Share a single in-flight request across all callers
// (Collect News, per-provider Collect now, double clicks) so the UI never
// generates that conflict itself.
let ingestionInFlight = null;

function sharedIngestionRequest(url) {
  if (ingestionInFlight) return ingestionInFlight;
  ingestionInFlight = api
    .post(url, {}, { timeout: 300000 })
    .then((response) => response.data)
    .finally(() => {
      ingestionInFlight = null;
    });
  return ingestionInFlight;
}

export const runIngestion = async () => sharedIngestionRequest("/ingestion/run");

export const getGlobalWeather = async (locations) => {
  const response = await api.post(
    "/weather/global",
    { locations },
    { timeout: 120000 }
  );
  return response.data;
};

export const getAiStatus = async (config = {}) => {
  const response = await api.get("/ai/status", config);
  return response.data;
};

export const getAiSuggestions = async (config = {}) => {
  const response = await api.get("/ai/suggestions", config);
  return response.data;
};

export const askAiAssistant = async (payload, config = {}) => {
  const response = await api.post("/ai/query", payload, config);
  return response.data;
};

export const getEventInteractionSummary = async (eventIds) => {
  const response = await api.get("/interactions/summary", {
    params: { event_ids: eventIds.join(",") },
  });

  return response.data;
};

export const getEventInteractions = async (eventId) => {
  const response = await api.get(`/events/${eventId}/interactions`);

  return response.data;
};

export const toggleEventLike = async (eventId) => {
  const response = await api.post(`/events/${eventId}/like`);

  return response.data;
};

export const addEventComment = async (eventId, { body }) => {
  const response = await api.post(`/events/${eventId}/comments`, {
    body,
  });

  return response.data;
};

export const deleteEventComment = async (eventId, commentId) => {
  const response = await api.delete(`/events/${eventId}/comments/${commentId}`);

  return response.data;
};



// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Phase 5 - Real-time delivery (WebSocket + recovery/read models)
// ---------------------------------------------------------------------------

/** Absolute ws(s) URL for the single shared realtime socket. */
export const realtimeSocketUrl = () => {
  if (API_BASE_URL) {
    return `${API_BASE_URL.replace(/^http/, "ws")}/api/realtime/ws`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/realtime/ws`;
};

export const getRealtimeHealth = async () => {
  const response = await api.get("/realtime/health");
  return response.data;
};

export const getRealtimeUpdates = async (sinceSeq = 0, limit = 200) => {
  const response = await api.get("/realtime/updates", {
    params: { since_seq: sinceSeq, limit },
  });
  return response.data;
};

export const getRealtimeStatistics = async () => {
  const response = await api.get("/realtime/statistics");
  return response.data;
};

export const getRealtimeHeatmap = async (params = {}) => {
  const response = await api.get("/realtime/heatmap", { params });
  return response.data;
};

export const getRealtimeNotifications = async (params = {}) => {
  const response = await api.get("/realtime/notifications", { params });
  return response.data;
};

// ---------------------------------------------------------------------------
// Phase 4 - Intelligence evaluation
// ---------------------------------------------------------------------------

export const getEvaluationDatasets = async () => {
  const response = await api.get("/evaluation/datasets");
  return response.data;
};

export const getEvaluationRuns = async (limit = 50) => {
  const response = await api.get("/evaluation/runs", { params: { limit } });
  return response.data;
};

export const getEvaluationRun = async (runId) => {
  const response = await api.get(`/evaluation/runs/${runId}`);
  return response.data;
};

export const startEvaluationRun = async (dataset = "dev") => {
  const response = await api.post("/evaluation/runs", { dataset });
  return response.data;
};

export const compareEvaluationRuns = async (baseline, candidate) => {
  const response = await api.get("/evaluation/compare", {
    params: { baseline, candidate },
  });
  return response.data;
};

export const evaluationExportUrl = (runId, format = "csv") =>
  `/api/evaluation/runs/${runId}/export?format=${format}`;





export const getHistoricalIntelligence = async (start, end, options = {}) => {
  const response = await api.get("/intelligence/history", {
    params: { start, end, ...options },
  });
  return response.data;
};

export const getHistoricalExplore = async (params) => {
  const response = await api.get("/intelligence/explore", { params });
  return response.data;
};

export const getHistoricalTrends = async (start, end, options = {}) => {
  const response = await api.get("/intelligence/trends", {
    params: { start, end, ...options },
  });
  return response.data;
};

export const getEventTimeline = async (eventId) => {
  const response = await api.get(`/intelligence/events/${eventId}/timeline`);
  return response.data;
};

export const getRelatedEvents = async (eventId) => {
  const response = await api.get(`/intelligence/events/${eventId}/related`);
  return response.data;
};

export const getEventSources = async (eventId) => {
  const response = await api.get(`/intelligence/events/${eventId}/sources`);
  return response.data;
};

export const compareHistoricalPeriods = async (periodA, periodB, scope = {}) => {
  const response = await api.post("/intelligence/compare", {
    period_a: periodA,
    period_b: periodB,
    scope,
  });
  return response.data;
};

/* ------------------------------------------------------------------ *
 * Intelligence platform endpoints (Phase 1-4)
 * ------------------------------------------------------------------ */

export const getDashboardOverview = async (hours = 24) => {
  const response = await api.get("/dashboard/overview", { params: { hours } });
  return response.data;
};

export const getMapEvents = async (params = {}, signal) => {
  const response = await api.get("/map/events", { params, signal });
  return response.data;
};

export const getIngestionStatus = async () => {
  const response = await api.get("/ingestion/status");
  return response.data;
};

export const getEventsPage = async (params = {}) => {
  const response = await api.get("/events", { params });
  return response.data;
};

export const getTaxonomy = async () => {
  const response = await api.get("/taxonomy");
  return response.data;
};

export const getProviders = async (history = false) => {
  const response = await api.get("/providers", { params: { history } });
  return response.data;
};

export const getIntelligenceGaps = async (windowDays = 7) => {
  const response = await api.get("/intelligence-gaps", { params: { window_days: windowDays } });
  return response.data;
};

export const getProviderHistory = async (provider, limit = 50) => {
  const response = await api.get("/providers/history", { params: { provider, limit } });
  return response.data;
};

export const getCountryRisk = async (countryCode, days = 30) => {
  const response = await api.get(`/countries/${countryCode}/risk`, { params: { days } });
  return response.data;
};

export const getCountriesSummary = async (days = 30) => {
  const response = await api.get("/countries", { params: { days } });
  return response.data;
};

export const getConvergence = async (params = {}) => {
  const response = await api.get("/convergence", { params });
  return response.data;
};

export const getSpatialConvergence = async () => {
  const response = await api.get("/spatial-convergence", { params: { window_hours: 24 } });
  return response.data;
};

export const getAnomalies = async (includeDismissed = false) => {
  const response = await api.get("/anomalies", { params: { include_dismissed: includeDismissed } });
  return response.data;
};

export const dismissAnomaly = async (anomalyId) => {
  await api.post(`/anomalies/${anomalyId}/dismiss`);
};

export const unifiedSearch = async (query) => {
  const response = await api.get("/search", { params: { q: query } });
  return response.data;
};

export const getEntities = async (params = {}) => {
  const response = await api.get("/entities", { params });
  return response.data;
};

export const getEntity = async (entityId) => {
  const response = await api.get(`/entities/${entityId}`);
  return response.data;
};

// Situation intelligence (Phase 2): distinct events linked into a
// developing situation — never merged. Mutations require sign-in.
export const getSituations = async (params = {}) => {
  const response = await api.get("/situations", { params });
  return response.data;
};

export const getSituation = async (situationId) => {
  const response = await api.get(`/situations/${situationId}`);
  return response.data;
};

export const discoverSituations = async (days = 14) => {
  const response = await api.post("/situations/discover", { days });
  return response.data;
};

export const updateSituation = async (situationId, patch) => {
  const response = await api.patch(`/situations/${situationId}`, patch);
  return response.data;
};

export const situationEventAction = async (situationId, eventId, action) => {
  const response = await api.post(`/situations/${situationId}/events`, {
    event_id: eventId,
    action,
  });
  return response.data;
};

export const mergeSituation = async (situationId, sourceId) => {
  const response = await api.post(`/situations/${situationId}/merge`, {
    source_id: sourceId,
  });
  return response.data;
};

export const splitSituation = async (situationId, eventIds, title) => {
  const response = await api.post(`/situations/${situationId}/split`, {
    event_ids: eventIds,
    title,
  });
  return response.data;
};

export const addSituationNote = async (situationId, body) => {
  const response = await api.post(`/situations/${situationId}/notes`, { body });
  return response.data;
};

// Actor & relationship intelligence (Phase 3).
export const getEntityGraph = async (entityId) => {
  const response = await api.get(`/entities/${entityId}/graph`);
  return response.data;
};

export const updateRelationshipVerification = async (relationshipId, verificationStatus) => {
  const response = await api.patch(`/entity-relationships/${relationshipId}`, {
    verification_status: verificationStatus,
  });
  return response.data;
};

// Claim verification (Phase 4).
export const getEventClaims = async (eventId) => {
  const response = await api.get(`/events/${eventId}/claims`);
  return response.data;
};

export const extractEventClaims = async (eventId) => {
  const response = await api.post(`/events/${eventId}/claims/extract`);
  return response.data;
};

export const patchClaim = async (claimId, patch) => {
  const response = await api.patch(`/claims/${claimId}`, patch);
  return response.data;
};

// Graph exploration (Phase 11) over existing tables, and grounded
// evidence retrieval (Phase 12 — retrieval only, never generation).
export const getGraphExplore = async (itemType, itemId, depth = 1) => {
  const response = await api.get("/graph/explore", {
    params: { item_type: itemType, item_id: itemId, depth },
  });
  return response.data;
};

export const searchEvidence = async (query) => {
  const response = await api.post("/ai/evidence", { query });
  return response.data;
};

// GeoJSON export (Phase 5) is a plain download, not an axios call.
export const geojsonUrl = (kind, days = 7) =>
  `${API_BASE_URL}/api/geoint/${kind}.geojson?days=${days}`;

// Early warning (Phase 7) and impact (Phase 6) — computed from
// stored reporting, always labelled with method and uncertainty.
export const getEarlyWarning = async (days = 7) => {
  const response = await api.get("/early-warning", { params: { days } });
  return response.data;
};

export const getCountryImpact = async (countryCode, days = 30) => {
  const response = await api.get(`/impact/countries/${countryCode}`, { params: { days } });
  return response.data;
};

// Investigation cases (Phase 9, owner-scoped).
export const getCases = async () => {
  const response = await api.get("/cases");
  return response.data;
};

export const getCase = async (caseId) => {
  const response = await api.get(`/cases/${caseId}`);
  return response.data;
};

export const createCase = async (payload) => {
  const response = await api.post("/cases", payload);
  return response.data;
};

export const updateCase = async (caseId, patch) => {
  const response = await api.patch(`/cases/${caseId}`, patch);
  return response.data;
};

export const deleteCase = async (caseId) => {
  await api.delete(`/cases/${caseId}`);
};

export const addCaseItem = async (caseId, payload) => {
  const response = await api.post(`/cases/${caseId}/items`, payload);
  return response.data;
};

export const removeCaseItem = async (caseId, itemRowId) => {
  await api.delete(`/cases/${caseId}/items/${itemRowId}`);
};

export const getAlerts = async (filters = {}) => {
  const params = typeof filters === "string" ? { status: filters } : filters;
  const response = await api.get("/alerts", { params });
  return response.data;
};

export const getAlertPreferences = async () => {
  const response = await api.get("/alerts/preferences");
  return response.data;
};

export const updateAlertPreferences = async (sensitivity) => {
  const response = await api.put("/alerts/preferences", { sensitivity });
  return response.data;
};

export const updateAlertStatus = async (alertId, status) => {
  const response = await api.post(`/alerts/${alertId}/status`, { status });
  return response.data;
};

export const snoozeAlert = async (alertId, until) => {
  const response = await api.post(`/alerts/${alertId}/snooze`, { until });
  return response.data;
};

export const muteAlertRule = async (ruleId, until) => {
  const response = await api.post(`/alert-rules/${ruleId}/mute`, { until });
  return response.data;
};

export const patchAlertRule = async (ruleId, payload) => {
  const response = await api.patch(`/alert-rules/${ruleId}`, payload);
  return response.data;
};

export const previewAlertRule = async (payload) => {
  const response = await api.post("/alert-rules/preview", payload);
  return response.data;
};

export const getAlertDiagnostics = async () => {
  const response = await api.get("/alerts/diagnostics");
  return response.data;
};

export const getAlertChannels = async () => (await api.get("/alerts/channels")).data;
export const getWebPushPublicKey = async () => (await api.get("/alerts/web-push/public-key")).data;
export const saveAlertChannel = async (payload) => (await api.post("/alerts/channels", payload)).data;
export const testAlertChannel = async (channelId) => (await api.post(`/alerts/channels/${channelId}/test`)).data;

export const getAlertRules = async () => {
  const response = await api.get("/alert-rules");
  return response.data;
};

/** @param {AlertRuleRequest} rule */
export const createAlertRule = async (rule) => {
  const response = await api.post("/alert-rules", rule);
  return response.data;
};

export const deleteAlertRule = async (ruleId) => {
  await api.delete(`/alert-rules/${ruleId}`);
};

export const getSavedSearches = async () => {
  const response = await api.get("/saved-searches");
  return response.data;
};

export const createSavedSearch = async (payload) => {
  const response = await api.post("/saved-searches", payload);
  return response.data;
};

export const deleteSavedSearch = async (searchId) => {
  await api.delete(`/saved-searches/${searchId}`);
};

export const generateReport = async (payload) => {
  const response = await api.post("/reports", payload, { timeout: 120000 });
  return response.data;
};

export const listReports = async () => {
  const response = await api.get("/reports");
  return response.data;
};

export const reportExportUrl = (reportId, format = "csv") =>
  `${API_BASE_URL}/api/reports/${reportId}/export?format=${format}`;

export const getSystemStatus = async () => {
  const response = await api.get("/system/status");
  return response.data;
};

export const runProviderIngestion = async (provider) =>
  sharedIngestionRequest(
    `/ingestion/run?providers=${encodeURIComponent(provider)}`
  );
