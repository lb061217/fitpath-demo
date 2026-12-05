const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const isStaticDeployment = [
  "github.io",
  "cdn.jsdelivr.net",
  "raw.githack.com",
  "cdn.statically.io"
].some(
  (domain) =>
    location.hostname === domain || location.hostname.endsWith(`.${domain}`)
);

const views = $$(".view");
const toast = $("#toast");
const integrationDialog = $("#integrationDialog");
const routeDesignerDialog = $("#routeDesignerDialog");
const routeDesignerCanvas = $("#routeDesignerCanvas");
const finishConfirm = $("#finishConfirm");
const cameraVideo = $("#cameraVideo");
const runVideo = $("#runVideo");
const faceCanvas = $("#faceCanvas");
const faceContext = faceCanvas.getContext("2d");

const pathMeta = {
  campus: {
    name: "星夜校园环线",
    loopKm: 2.4,
    helper: "夜间照明充足，轻微起伏"
  },
  track: {
    name: "标准操场循环",
    loopKm: 1.6,
    helper: "每圈节奏稳定，适合配速训练"
  },
  custom: {
    name: "自由折返路线",
    loopKm: 1.2,
    helper: "动态路径，适合短时训练"
  }
};

const intensityMeta = {
  1: {
    label: "轻松 · 可以完整交谈",
    pace: 450,
    cadence: 158
  },
  2: {
    label: "适中 · 可以短句交谈",
    pace: 390,
    cadence: 168
  },
  3: {
    label: "挑战 · 呼吸明显加快",
    pace: 345,
    cadence: 178
  }
};

const activityMeta = {
  run: {
    label: "跑步",
    shortLabel: "RUN",
    pace: { 1: 450, 2: 390, 3: 345 },
    cadence: { 1: 158, 2: 168, 3: 178 },
    cadenceUnit: "步 / 分钟"
  },
  walk: {
    label: "快走",
    shortLabel: "WALK",
    pace: { 1: 720, 2: 660, 3: 600 },
    cadence: { 1: 108, 2: 120, 3: 130 },
    cadenceUnit: "步 / 分钟"
  },
  cycle: {
    label: "骑行",
    shortLabel: "CYCLE",
    pace: { 1: 240, 2: 210, 3: 180 },
    cadence: { 1: 76, 2: 86, 3: 96 },
    cadenceUnit: "转 / 分钟"
  }
};

const campusRoute = [
  [0.08, 0.67],
  [0.17, 0.42],
  [0.31, 0.26],
  [0.48, 0.33],
  [0.58, 0.56],
  [0.72, 0.68],
  [0.88, 0.58],
  [0.91, 0.35]
];

const trackRoute = [
  [0.12, 0.57],
  [0.16, 0.34],
  [0.3, 0.25],
  [0.5, 0.25],
  [0.7, 0.25],
  [0.84, 0.34],
  [0.88, 0.57],
  [0.84, 0.76],
  [0.7, 0.82],
  [0.5, 0.82],
  [0.3, 0.82],
  [0.16, 0.76],
  [0.12, 0.57]
];

const customRoute = [
  [0.08, 0.72],
  [0.22, 0.28],
  [0.38, 0.71],
  [0.52, 0.3],
  [0.68, 0.66],
  [0.82, 0.32],
  [0.92, 0.58]
];

const state = {
  view: "home",
  selectedPath: "campus",
  activityType: "run",
  trackingMode: "simulation",
  gpsConsent: false,
  gpsWatchId: null,
  gpsTrack: [],
  gpsError: "",
  duration: 600,
  intensity: 2,
  consent: false,
  cameraMode: "none",
  stream: null,
  detector: null,
  detectorSupported: false,
  cameraReady: false,
  facePresent: false,
  faceSamples: 0,
  facePresentSamples: 0,
  missingFaceTicks: 0,
  faceTimer: null,
  runStatus: "idle",
  elapsedMs: 0,
  lastFrameTime: null,
  animationFrame: null,
  runStartedAt: 0,
  runFinishAt: 0,
  lastRunDrawAt: 0,
  lastRunStatsAt: 0,
  lastDesignerDrawAt: 0,
  steps: 0,
  stepTimes: [],
  sensorEnabled: false,
  motionLastStepAt: 0,
  motionFiltered: 9.8,
  motionHandler: null,
  audioContext: null,
  audioNodes: null,
  toastTimer: null,
  finalReport: null,
  runStarting: false,
  customRoute: {
    name: "自由折返路线",
    points: customRoute.map((point) => [...point]),
    closed: false,
    loopKm: 1.2,
    geo: null
  },
  designer: {
    points: customRoute.map((point) => [...point]),
    draggingIndex: -1,
    previousPath: "campus",
    previewFrame: null,
    mode: "canvas",
    geoPoints: [],
    canvasBackup: [],
    geoDirty: false,
    locationLabel: "",
    locationAddress: ""
  },
  map: {
    config: null,
    instance: null,
    markers: [],
    polyline: null,
    geocoder: null,
    loadPromise: null,
    initialized: false,
    runtimeAlert: "",
    geocodeTimer: null,
    geocodeSequence: 0,
    tapStart: null
  },
  officialBridge: {
    status: null,
    authenticated: false,
    trainingSessionId: null,
    receipt: null,
    submission: null,
    idempotencyKey: null,
    error: null,
    pollTimer: null
  }
};

const starSeed = Array.from({ length: 80 }, (_, index) => {
  const x = ((index * 73) % 101) / 100;
  const y = ((index * 37) % 71) / 100;
  const size = 0.4 + ((index * 19) % 18) / 10;
  return { x, y, size, phase: index * 0.31 };
});

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatPace(secondsPerKm) {
  const safe = Math.max(1, Math.round(secondsPerKm));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}'${String(seconds).padStart(2, "0")}"`;
}

function currentElapsedSeconds() {
  return state.elapsedMs / 1000;
}

function currentPaceSeconds() {
  const base = activityMeta[state.activityType].pace[state.intensity];
  const wobble = Math.sin(currentElapsedSeconds() / 9) * 5 + Math.sin(currentElapsedSeconds() / 3.2) * 2;
  return base + wobble;
}

function currentDistanceKm() {
  return currentElapsedSeconds() / currentPaceSeconds();
}

function currentCadence() {
  if (state.stepTimes.length > 2) {
    const recent = state.stepTimes.filter((time) => Date.now() - time < 12000);
    if (recent.length > 2) {
      const span = Math.max(4, (recent[recent.length - 1] - recent[0]) / 1000);
      return Math.round(((recent.length - 1) / span) * 60);
    }
  }
  return Math.round(
    activityMeta[state.activityType].cadence[state.intensity] +
      Math.sin(currentElapsedSeconds() / 2.7) * 2
  );
}

function updateSystemTime() {
  const now = new Date();
  $("#systemTime").textContent = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(now);
  $("#todayLabel").textContent = `TODAY · ${new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "short"
  }).format(now)}`;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.toggle("is-dock-safe", state.view === "setup");
  toast.classList.add("is-visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function installMapAlertBridge() {
  window.alert = (message) => {
    const text = String(message || "百度地图返回了未知警告").slice(0, 240);
    state.map.runtimeAlert = text;
    showToast(`百度地图：${text}`);
    if (routeDesignerDialog.open && state.designer.mode === "map") {
      showMapUnavailable("百度地图校验失败", text);
    }
  };
}

class ApiClientError extends Error {
  constructor(message, code = "API_ERROR", status = 0) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

async function rawApiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");
  if (options.body != null) headers.set("Content-Type", "application/json");
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers,
    signal: options.signal || AbortSignal.timeout(6000)
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: { message: text } };
    }
  }
  if (!response.ok) {
    throw new ApiClientError(
      data?.error?.message || `请求失败（HTTP ${response.status}）`,
      data?.error?.code || "API_ERROR",
      response.status
    );
  }
  return data;
}

async function authenticateDemoSession() {
  if (state.officialBridge.status?.identityMode === "trusted_proxy") return;
  if (state.officialBridge.authenticated) return;
  await rawApiRequest("/api/v1/auth/demo", {
    method: "POST",
    body: JSON.stringify({})
  });
  state.officialBridge.authenticated = true;
}

async function apiRequest(path, options = {}, allowAuthRetry = true) {
  try {
    return await rawApiRequest(path, options);
  } catch (error) {
    if (
      error.status === 401 &&
      allowAuthRetry &&
      (state.officialBridge.status?.identityMode || "demo") === "demo"
    ) {
      await authenticateDemoSession();
      return apiRequest(path, options, false);
    }
    throw error;
  }
}

function setOfficialPill(kind, text) {
  const pill = $("#officialModePill");
  if (!pill) return;
  pill.classList.remove("is-checking", "is-sandbox", "is-live", "is-error");
  if (kind) pill.classList.add(kind);
  pill.textContent = text;
}

function setOfficialMessage(message, options = {}) {
  if ($("#officialStatusText")) $("#officialStatusText").textContent = message;
  if (options.receipt) $("#officialReceiptStatus").textContent = options.receipt;
  if (options.footnote) $("#officialFootnote").textContent = options.footnote;
}

function refreshOfficialSubmitUI() {
  const button = $("#submitOfficial");
  if (!button) return;
  const { status, receipt, submission } = state.officialBridge;
  const consent = $("#officialConsent")?.checked;
  const liveBlocked = status?.mode === "live" && !status.liveReady;
  button.classList.remove("is-success", "is-error");

  if (submission?.status === "sandbox_verified") {
    button.disabled = true;
    button.classList.add("is-success");
    $("span", button).textContent = "沙箱校验通过 · 未发送官方";
    return;
  }
  if (submission?.status === "submitted_to_platform") {
    button.disabled = true;
    button.classList.add("is-success");
    $("span", button).textContent = "已提交 · 等待平台认定";
    return;
  }
  if (!receipt) {
    button.disabled = true;
    $("span", button).textContent = liveBlocked ? "服务端未配置官方接入" : "等待服务端回执";
    return;
  }
  if (liveBlocked) {
    button.disabled = true;
    button.classList.add("is-error");
    $("span", button).textContent = "官方连接配置不完整";
    return;
  }
  button.disabled = !consent;
  $("span", button).textContent =
    status?.mode === "sandbox" ? "运行沙箱提交校验" : "提交到体适能";
}

async function loadIntegrationStatus() {
  if (isStaticDeployment) {
    state.officialBridge.status = {
      mode: "static",
      identityMode: "static",
      liveReady: false
    };
    setOfficialPill("is-sandbox", "静态演示");
    setOfficialMessage("当前是 GitHub Pages 静态版本，训练记录保存在浏览器本地。", {
      receipt: "仅本地",
      footnote: "官方审核桥接需要另行部署 Node.js 服务端。"
    });
    refreshOfficialSubmitUI();
    return state.officialBridge.status;
  }
  try {
    const status = await rawApiRequest("/api/v1/integration/status");
    state.officialBridge.status = status;
    if (status.mode === "sandbox") {
      setOfficialPill("is-sandbox", "沙箱模式");
      setOfficialMessage(status.message, {
        footnote: "沙箱校验不会把数据发往体适能官方系统。"
      });
    } else if (status.liveReady) {
      setOfficialPill("is-live", "官方连接已配置");
      setOfficialMessage(status.message, {
        footnote: "提交成功仅表示平台已接收，是否计入成绩由平台决定。"
      });
    } else {
      setOfficialPill("is-error", "配置不完整");
      setOfficialMessage(status.message, {
        footnote: "请在服务端补齐环境变量后重启，前端不会接触平台密钥。"
      });
    }
    refreshOfficialSubmitUI();
    return status;
  } catch (error) {
    state.officialBridge.status = null;
    setOfficialPill("is-error", "桥接不可用");
    setOfficialMessage(`无法连接服务端官方接入桥接：${error.message}`, {
      footnote: "本地训练报告仍可导出，但当前不能提交。"
    });
    refreshOfficialSubmitUI();
    return null;
  }
}

async function beginOfficialTrainingSession() {
  state.officialBridge.trainingSessionId = null;
  state.officialBridge.receipt = null;
  state.officialBridge.submission = null;
  state.officialBridge.idempotencyKey = null;
  state.officialBridge.error = null;
  if (isStaticDeployment) {
    state.officialBridge.error = "当前为 GitHub Pages 静态版本";
    return null;
  }
  try {
    if (!state.officialBridge.status) await loadIntegrationStatus();
    await authenticateDemoSession();
    const result = await apiRequest("/api/v1/training-sessions", {
      method: "POST",
      body: JSON.stringify({
        routeKey: state.selectedPath,
        targetDurationSeconds: state.duration,
        intensity: state.intensity,
        cameraMode: state.cameraMode === "camera" ? "camera" : "demo",
        activityType: state.activityType,
        trackingMode: state.trackingMode,
        gpsConsent: state.trackingMode === "gps" && state.gpsConsent,
        customRoute:
          state.selectedPath === "custom"
            ? {
                name: state.customRoute.name,
                loopKm: state.customRoute.loopKm,
                closed: state.customRoute.closed,
                pointCount: state.customRoute.points.length,
                points: state.customRoute.points.map(([x, y]) => [
                  Number(x.toFixed(4)),
                  Number(y.toFixed(4))
                ]),
                geo: state.customRoute.geo
              }
            : null
      })
    });
    state.officialBridge.trainingSessionId = result.trainingSessionId;
    return result;
  } catch (error) {
    state.officialBridge.error = error.message;
    showToast(`官方桥接未建立：${error.message}。本次仍会生成本地训练报告。`);
    return null;
  }
}

async function completeOfficialTrainingSession(report) {
  if (!state.officialBridge.trainingSessionId) {
    if (state.finalReport?.gps?.consentToUpload) {
      state.finalReport.gps.uploadStatus = "local_only";
      updateGpsSummary(state.finalReport);
    }
    if (isStaticDeployment) {
      setOfficialPill("is-sandbox", "本地训练");
      setOfficialMessage("报告已生成。GitHub Pages 静态版本不包含官方审核服务端。", {
        receipt: "仅本地",
        footnote: "如需官方审核，请另行部署 Node.js 服务端。"
      });
    } else {
      setOfficialPill("is-error", "无服务端会话");
      setOfficialMessage("服务端训练会话未建立，本次报告只能本地导出。", {
        receipt: "不可用",
        footnote: "官方提交必须基于服务端签发的训练回执。"
      });
    }
    refreshOfficialSubmitUI();
    return;
  }
  setOfficialPill("is-checking", "校验中");
  setOfficialMessage("正在由服务端校验训练指标并签发短期回执…", {
    receipt: "校验中"
  });
  try {
    const result = await apiRequest(
      `/api/v1/training-sessions/${encodeURIComponent(state.officialBridge.trainingSessionId)}/complete`,
      {
        method: "POST",
        body: JSON.stringify({
          durationSeconds: report.metrics.durationSeconds,
          distanceMeters: report.metrics.distanceMeters,
          averageCadenceSpm: report.metrics.averageCadenceSpm,
          cadenceSource: report.metrics.cadenceSource,
          cameraMode: report.verification.mode,
          facePresenceRatePercent: report.verification.facePresenceRatePercent,
          gps: report.gps?.consentToUpload
            ? {
                mode: "continuous",
                consent: true,
                pointCount: report.gps.actualPointCount,
                points: report.gps.points
              }
            : null
        })
      }
    );
    state.officialBridge.receipt = result.receipt;
    state.officialBridge.idempotencyKey = crypto.randomUUID();
    state.finalReport.officialBridge = {
      trainingSessionId: result.receipt.trainingSessionId,
      receiptId: result.receipt.receiptId,
      receiptIssuedAt: result.receipt.issuedAt,
      receiptExpiresAt: result.receipt.expiresAt,
      eligibleForSubmission: true,
      officialStatus: "not_yet_submitted"
    };
    if (state.finalReport.gps?.consentToUpload) {
      state.finalReport.gps.uploadStatus = result.gpsAccepted
        ? "uploaded"
        : "upload_failed";
      updateGpsSummary(state.finalReport);
    }
    setOfficialMessage(
      state.officialBridge.status?.mode === "sandbox"
        ? "服务端回执已签发。当前为沙箱，提交只做本地签名与幂等验证。"
        : "服务端回执已签发，确认授权后可提交到体适能。",
      {
        receipt: "已签发 · 15 分钟有效"
      }
    );
    setOfficialPill(
      state.officialBridge.status?.mode === "sandbox" ? "is-sandbox" : "is-live",
      state.officialBridge.status?.mode === "sandbox" ? "回执已签发" : "可提交官方"
    );
  } catch (error) {
    state.officialBridge.error = error.message;
    state.officialBridge.receipt = null;
    if (state.finalReport?.gps?.consentToUpload) {
      state.finalReport.gps.uploadStatus = "upload_failed";
      updateGpsSummary(state.finalReport);
    }
    setOfficialPill("is-error", "回执签发失败");
    setOfficialMessage(`服务端未签发回执：${error.message}`, {
      receipt: "签发失败",
      footnote: "不能跳过服务端校验直接提交训练数据。"
    });
  }
  refreshOfficialSubmitUI();
}

async function submitOfficialRecord() {
  const { receipt, trainingSessionId, status, submission } = state.officialBridge;
  const consent = $("#officialConsent")?.checked;
  const button = $("#submitOfficial");
  if (!receipt || !trainingSessionId || submission || !consent) return;
  if (status?.mode === "live" && !status.liveReady) {
    showToast("官方连接配置不完整，请先检查服务端环境变量。");
    return;
  }
  button.disabled = true;
  button.classList.remove("is-error");
  $("span", button).textContent = status?.mode === "sandbox" ? "正在验证沙箱提交…" : "正在提交…";
  if (!state.officialBridge.idempotencyKey) {
    state.officialBridge.idempotencyKey = crypto.randomUUID();
  }
  try {
    const result = await apiRequest("/api/v1/submissions", {
      method: "POST",
      headers: {
        "Idempotency-Key": state.officialBridge.idempotencyKey
      },
      body: JSON.stringify({
        trainingSessionId,
        receipt,
        consent: {
          granted: true,
          version: "2026-12-04",
          grantedAt: new Date().toISOString()
        }
      })
    });
    state.officialBridge.submission = result;
    state.finalReport.officialBridge = {
      ...state.finalReport.officialBridge,
      submissionId: result.submissionId,
      submissionStatus: result.status,
      official: result.official,
      platformRecordId: result.platformRecordId,
      submittedAt: result.submittedAt || new Date().toISOString()
    };
    if (result.status === "sandbox_verified") {
      setOfficialPill("is-sandbox", "沙箱校验通过");
      setOfficialMessage("提交链路、服务端签名和幂等机制均已通过。本次数据没有发往体适能官方系统。", {
        receipt: "已验签",
        footnote: "沙箱成功不等于官方成绩，正式成绩只能由平台认定。"
      });
      showToast("沙箱提交校验通过，未发送到官方系统。");
    } else {
      setOfficialPill("is-live", "已提交到官方");
      setOfficialMessage(result.message || "训练记录已提交，等待平台审核。", {
        receipt: "已验签",
        footnote: "最终状态以官方平台或回调为准。"
      });
      showToast("训练记录已提交到官方平台，等待平台认定。");
      scheduleSubmissionPolling(result.submissionId);
    }
    refreshOfficialSubmitUI();
  } catch (error) {
    state.officialBridge.idempotencyKey = crypto.randomUUID();
    button.classList.add("is-error");
    $("span", button).textContent = "提交失败，点击重试";
    button.disabled = !$("#officialConsent")?.checked;
    setOfficialPill("is-error", "提交失败");
    setOfficialMessage(`提交未完成：${error.message}`, {
      footnote: "失败原因已脱敏。请确认授权、网络与官方配置后重试。"
    });
    showToast(`提交失败：${error.message}`);
  }
}

function scheduleSubmissionPolling(submissionId, attempt = 0) {
  clearTimeout(state.officialBridge.pollTimer);
  if (!submissionId || attempt >= 12) return;
  state.officialBridge.pollTimer = setTimeout(async () => {
    try {
      const current = await apiRequest(
        `/api/v1/submissions/${encodeURIComponent(submissionId)}`
      );
      state.officialBridge.submission = {
        ...state.officialBridge.submission,
        ...current
      };
      if (current.platformStatus) {
        setOfficialPill("is-live", "平台已回传");
        setOfficialMessage(
          `体适能平台状态：${current.platformStatus}。最终是否计入成绩以平台记录为准。`,
          {
            receipt: "已验签",
            footnote: `最近更新：${new Date(current.lastWebhookAt || Date.now()).toLocaleString("zh-CN")}`
          }
        );
        return;
      }
      scheduleSubmissionPolling(submissionId, attempt + 1);
    } catch {
      scheduleSubmissionPolling(submissionId, attempt + 1);
    }
  }, 5000);
}

function setCameraStatus(kind, message) {
  const node = $("#cameraStatus");
  node.classList.remove("is-live", "is-error");
  if (kind) node.classList.add(kind);
  $("span", node).textContent = message;
}

function setView(name, options = {}) {
  if (!views.some((view) => view.dataset.view === name)) return;

  if ((state.view === "camera" || state.view === "run") && name !== "run") {
    stopCamera();
  }
  if (state.view === "run" && name !== "run" && state.runStatus === "running") {
    pauseRun(false);
  }

  state.view = name;
  views.forEach((view) => view.classList.toggle("is-active", view.dataset.view === name));
  const active = $(`[data-view="${name}"]`);
  if (active) active.scrollTop = 0;

  if (name === "home") {
    requestAnimationFrame(drawHomeRoute);
  }
  if (name === "run") {
    prepareRunPreview();
    requestAnimationFrame(drawRunScene);
  }
  if (name === "report") {
    requestAnimationFrame(drawReportMap);
  }

  if (options.updateHash !== false) {
    history.replaceState(null, "", name === "home" ? "#home" : `#${name}`);
  }
}

function goToView(name) {
  const order = ["home", "setup", "camera", "run", "report"];
  const current = order.indexOf(state.view);
  const next = order.indexOf(name);
  if (current > -1 && next > -1 && Math.abs(next - current) > 1 && !["home", "setup"].includes(name)) {
    showToast("请按训练流程继续。");
    return;
  }
  setView(name);
}

function selectPath(path) {
  state.selectedPath = path;
  $$(".path-card").forEach((card) => {
    const selected = card.dataset.path === path;
    card.classList.toggle("is-selected", selected);
    card.setAttribute("aria-checked", String(selected));
  });
}

function selectedRouteMeta() {
  if (state.selectedPath === "custom") {
    return {
      name: state.customRoute.name,
      loopKm: state.customRoute.loopKm,
      helper: "自定义实时模拟路径"
    };
  }
  return pathMeta[state.selectedPath];
}

function selectActivity(activity) {
  if (!activityMeta[activity]) return;
  state.activityType = activity;
  $$("[data-activity]").forEach((button) => {
    const selected = button.dataset.activity === activity;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-checked", String(selected));
  });
  $("#cadenceUnit").textContent = activityMeta[activity].cadenceUnit;
}

function selectTrackingMode(mode) {
  if (!["simulation", "gps"].includes(mode)) return;
  state.trackingMode = mode;
  $$("[data-tracking-mode]").forEach((button) => {
    const selected = button.dataset.trackingMode === mode;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-checked", String(selected));
  });
  $("#gpsConsentRow").hidden = mode !== "gps";
  $("#trackingModeHint").textContent =
    mode === "gps" ? "持续采集 GPS，完成时按授权上传" : "仅模拟路径";
  updateConsent();
}

function updateGpsConsent() {
  state.gpsConsent = $("#gpsConsentCheckbox").checked;
  updateConsent();
}

function updateGpsLivePill() {
  const pill = $("#gpsLivePill");
  if (!pill) return;
  pill.hidden =
    state.trackingMode !== "gps" ||
    !["idle", "running", "paused"].includes(state.runStatus);
  $("span", pill).textContent = state.gpsError
    ? "GPS 不可用"
    : `GPS ${state.gpsTrack.length} 点`;
}

function recordGpsPosition(position) {
  const point = {
    lat: Number(position.coords.latitude.toFixed(7)),
    lng: Number(position.coords.longitude.toFixed(7)),
    accuracy: Number(
      Math.min(9999, position.coords.accuracy || 0).toFixed(1)
    ),
    altitude:
      Number.isFinite(position.coords.altitude)
        ? Number(position.coords.altitude.toFixed(1))
        : null,
    speed:
      Number.isFinite(position.coords.speed)
        ? Number(Math.max(0, position.coords.speed).toFixed(2))
        : null,
    timestamp: new Date(position.timestamp).toISOString()
  };
  const last = state.gpsTrack[state.gpsTrack.length - 1];
  if (
    last &&
    calculateGeographicDistance([last, point], false) < 0.002 &&
    Date.parse(point.timestamp) - Date.parse(last.timestamp) < 2500
  ) {
    return;
  }
  state.gpsTrack.push(point);
  if (state.gpsTrack.length > 3000) state.gpsTrack.shift();
  state.gpsError = "";
  updateGpsLivePill();
}

function startGpsTracking() {
  if (
    state.trackingMode !== "gps" ||
    !state.gpsConsent ||
    state.gpsWatchId !== null
  ) {
    return;
  }
  if (!navigator.geolocation) {
    state.gpsError = "浏览器不支持定位";
    showToast("当前浏览器不支持 GPS 定位，将继续路径模拟。");
    updateGpsLivePill();
    return;
  }
  if (!window.isSecureContext && !["localhost", "127.0.0.1"].includes(location.hostname)) {
    state.gpsError = "GPS 需要 HTTPS";
    showToast("GPS 持续采集需要 HTTPS 页面。");
    updateGpsLivePill();
    return;
  }
  state.gpsError = "";
  updateGpsLivePill();
  state.gpsWatchId = navigator.geolocation.watchPosition(
    recordGpsPosition,
    (error) => {
      state.gpsError =
        error.code === error.PERMISSION_DENIED
          ? "定位权限被拒绝"
          : "定位暂时不可用";
      showToast(`${state.gpsError}，路径模拟会继续。`);
      updateGpsLivePill();
    },
    {
      enableHighAccuracy: true,
      maximumAge: 1500,
      timeout: 12000
    }
  );
}

function stopGpsTracking() {
  if (state.gpsWatchId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(state.gpsWatchId);
  }
  state.gpsWatchId = null;
  $("#gpsLivePill").hidden = true;
}

function sampleGpsTrack(maxPoints = 720) {
  if (state.gpsTrack.length <= maxPoints) {
    return state.gpsTrack.map((point) => ({ ...point }));
  }
  const step = (state.gpsTrack.length - 1) / (maxPoints - 1);
  return Array.from({ length: maxPoints }, (_, index) => ({
    ...state.gpsTrack[Math.round(index * step)]
  }));
}

function calculateRouteLength(points, closed) {
  if (points.length < 2) return 0;
  const route = closed ? [...points, points[0]] : points;
  let normalizedLength = 0;
  for (let index = 0; index < route.length - 1; index += 1) {
    normalizedLength += Math.hypot(
      route[index + 1][0] - route[index][0],
      route[index + 1][1] - route[index][1]
    );
  }
  return Math.max(0.18, Number((normalizedLength * 0.45).toFixed(2)));
}

function calculateGeographicDistance(geoPoints, closed) {
  if (!Array.isArray(geoPoints) || geoPoints.length < 2) return 0;
  const route = closed ? [...geoPoints, geoPoints[0]] : geoPoints;
  let distanceKm = 0;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  for (let index = 0; index < route.length - 1; index += 1) {
    const from = route[index];
    const to = route[index + 1];
    const deltaLat = toRadians(to.lat - from.lat);
    const deltaLng = toRadians(to.lng - from.lng);
    const lat1 = toRadians(from.lat);
    const lat2 = toRadians(to.lat);
    const a =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
    distanceKm += 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return Number(distanceKm.toFixed(2));
}

function updateCustomRouteCard() {
  const { points, name, closed, loopKm, geo } = state.customRoute;
  $("#customRouteCardName").textContent = name || "我的自由路线";
  $("#customRouteCardMeta").textContent = `${geo ? "百度地图" : "本地画布"} · ${loopKm.toFixed(
    2
  )} km · ${closed ? "闭合" : "开放"}`;
  const route = closed && points.length > 1 ? [...points, points[0]] : points;
  $("#customRouteMiniPath").setAttribute(
    "d",
    route
      .map(
        ([x, y], index) =>
          `${index === 0 ? "M" : "L"}${(5 + x * 150).toFixed(1)} ${(5 + y * 50).toFixed(1)}`
      )
      .join(" ")
  );
}

function loadSavedCustomRoute() {
  try {
    const stored = JSON.parse(localStorage.getItem("fitpath.customRoute.v1") || "null");
    if (
      stored &&
      Array.isArray(stored.points) &&
      stored.points.length >= 2 &&
      stored.points.every(
        (point) =>
          Array.isArray(point) &&
          point.length === 2 &&
          point.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)
      )
    ) {
      state.customRoute = {
        name: String(stored.name || "我的自由路线").slice(0, 20),
        points: stored.points.slice(0, 24).map((point) => [...point]),
        closed: Boolean(stored.closed),
        loopKm:
          stored.geo &&
          Array.isArray(stored.geo.points) &&
          stored.geo.points.length >= 2
            ? calculateGeographicDistance(stored.geo.points, Boolean(stored.closed))
            : calculateRouteLength(stored.points, Boolean(stored.closed)),
        geo:
          stored.geo &&
          stored.geo.provider === "baidu" &&
          Array.isArray(stored.geo.points) &&
          stored.geo.points.length >= 2 &&
          stored.geo.points.every(
            (point) =>
              Number.isFinite(point?.lng) &&
              Number.isFinite(point?.lat)
          )
            ? {
                provider: "baidu",
                points: stored.geo.points.slice(0, 24).map((point) => ({
                  lng: point.lng,
                  lat: point.lat
                })),
                locationLabel: String(
                  stored.geo.locationLabel || "已选择地图位置"
                ).slice(0, 80),
                address: String(stored.geo.address || "").slice(0, 160)
              }
            : null
      };
      state.designer.points = state.customRoute.points.map((point) => [...point]);
      state.designer.geoPoints = state.customRoute.geo
        ? state.customRoute.geo.points.map((point) => ({ ...point }))
        : [];
      state.designer.locationLabel =
        state.customRoute.geo?.locationLabel || "";
      state.designer.locationAddress =
        state.customRoute.geo?.address || "";
    }
  } catch {
    // Invalid local data falls back to the built-in route.
  }
  updateCustomRouteCard();
}

function persistCustomRoute() {
  try {
    localStorage.setItem(
      "fitpath.customRoute.v1",
      JSON.stringify({
        name: state.customRoute.name,
        points: state.customRoute.points,
        closed: state.customRoute.closed,
        geo: state.customRoute.geo
      })
    );
  } catch {
    showToast("浏览器未允许保存路线，本次页面内仍可使用。");
  }
}

function designerPathPoints() {
  if (state.designer.points.length < 2) return state.designer.points;
  return $("#customRouteLoop").checked
    ? [...state.designer.points, state.designer.points[0]]
    : state.designer.points;
}

function updateDesignerStats() {
  const points = state.designer.points;
  const closed = $("#customRouteLoop").checked;
  const geoDistance = calculateGeographicDistance(
    state.designer.geoPoints,
    closed
  );
  const distance =
    state.designer.mode === "map" && state.designer.geoPoints.length >= 2
      ? geoDistance
      : calculateRouteLength(points, closed);
  $("#designerPointCount").textContent = points.length;
  $("#designerDistance").textContent = `${distance.toFixed(2)} km`;
  $("#designerStatus").textContent =
    points.length === 0
      ? "等待绘制"
      : points.length === 1
        ? "再添加一个节点"
        : state.designer.mode === "map"
          ? "百度地图路线"
          : closed
          ? "闭合路径"
          : "开放路径";
  $("#saveCustomRoute").disabled = points.length < 2 || distance <= 0;
}

function drawDesignerCanvas(timestamp = performance.now()) {
  if (!routeDesignerDialog.open) return;
  const { context, width, height } = setupCanvas(routeDesignerCanvas);
  context.clearRect(0, 0, width, height);

  const background = context.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#103541");
  background.addColorStop(0.52, "#0a2735");
  background.addColorStop(1, "#071a26");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(
    width * 0.62,
    height * 0.46,
    4,
    width * 0.62,
    height * 0.46,
    width * 0.58
  );
  glow.addColorStop(0, "rgba(78, 232, 188, .12)");
  glow.addColorStop(1, "rgba(78, 232, 188, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "rgba(170, 255, 231, .045)";
  context.lineWidth = 1;
  for (let x = 18; x < width; x += 28) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 18; y < height; y += 28) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  const padding = 26;
  const points = state.designer.points.map(([x, y]) => [
    padding + x * (width - padding * 2),
    padding + y * (height - padding * 2)
  ]);
  const closed = $("#customRouteLoop").checked;

  if (points.length === 0) {
    context.save();
    context.textAlign = "center";
    context.fillStyle = "rgba(219, 255, 243, .82)";
    context.font = `600 ${Math.max(12, width * 0.038)}px "Microsoft YaHei", sans-serif`;
    context.fillText("点击画布添加第一个节点", width / 2, height / 2 - 8);
    context.fillStyle = "rgba(120, 156, 160, .72)";
    context.font = `400 ${Math.max(8, width * 0.022)}px "Microsoft YaHei", sans-serif`;
    context.fillText("节点之间会自动连接成平滑路径", width / 2, height / 2 + 15);
    context.restore();
    return;
  }

  if (points.length >= 2) {
    const routePointsForPath = closed ? [...points, points[0]] : points;
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    createSmoothPath(context, routePointsForPath);
    context.strokeStyle = "rgba(95, 245, 196, .1)";
    context.lineWidth = 16;
    context.stroke();

    createSmoothPath(context, routePointsForPath);
    const pathGradient = context.createLinearGradient(0, 0, width, height);
    pathGradient.addColorStop(0, "rgba(56, 213, 232, .75)");
    pathGradient.addColorStop(0.55, "rgba(106, 245, 193, .98)");
    pathGradient.addColorStop(1, "rgba(203, 255, 112, .84)");
    context.strokeStyle = pathGradient;
    context.lineWidth = 3;
    context.setLineDash([6, 5]);
    context.lineDashOffset = -(timestamp / 90) % 11;
    context.stroke();
    context.setLineDash([]);
    context.restore();

    const previewRoute = closed ? [...points, points[0]] : points;
    const previewProgress = ((timestamp / 7000) % 1 + 1) % 1;
    const [runnerX, runnerY] = pointAlongRoute(previewRoute, previewProgress);
    context.beginPath();
    context.arc(runnerX, runnerY, 18, 0, Math.PI * 2);
    context.fillStyle = "rgba(203, 255, 112, .1)";
    context.fill();
    context.beginPath();
    context.arc(runnerX, runnerY, 5.5, 0, Math.PI * 2);
    context.fillStyle = "#cbff70";
    context.fill();
    context.strokeStyle = "#08221f";
    context.lineWidth = 2;
    context.stroke();
  }

  points.forEach(([x, y], index) => {
    context.beginPath();
    context.arc(x, y, index === 0 ? 7 : 5, 0, Math.PI * 2);
    context.fillStyle = index === 0 ? "#6af5c1" : "#d8fff3";
    context.fill();
    context.strokeStyle = "#09212c";
    context.lineWidth = 2;
    context.stroke();
    if (index === 0) {
      context.beginPath();
      context.arc(x, y, 12, 0, Math.PI * 2);
      context.strokeStyle = "rgba(106, 245, 193, .22)";
      context.lineWidth = 1;
      context.stroke();
    }
  });
}

function designerPreviewLoop(timestamp) {
  if (!routeDesignerDialog.open) {
    state.designer.previewFrame = null;
    return;
  }
  if (
    state.designer.mode === "canvas" &&
    timestamp - state.lastDesignerDrawAt >= 32
  ) {
    state.lastDesignerDrawAt = timestamp;
    drawDesignerCanvas(timestamp);
  }
  state.designer.previewFrame = requestAnimationFrame(designerPreviewLoop);
}

async function openRouteDesigner() {
  state.designer.previousPath = state.selectedPath;
  state.designer.points = state.customRoute.points.map((point) => [...point]);
  state.designer.canvasBackup = state.customRoute.points.map((point) => [...point]);
  state.designer.geoPoints = state.customRoute.geo
    ? state.customRoute.geo.points.map((point) => ({ ...point }))
    : [];
  state.designer.geoDirty = false;
  state.designer.locationLabel = state.customRoute.geo?.locationLabel || "";
  state.designer.locationAddress = state.customRoute.geo?.address || "";
  state.designer.draggingIndex = -1;
  $("#customRouteNameInput").value = state.customRoute.name;
  $("#customRouteLoop").checked = state.customRoute.closed;
  updateDesignerStats();
  if (typeof routeDesignerDialog.showModal === "function") {
    routeDesignerDialog.showModal();
  }
  cancelAnimationFrame(state.designer.previewFrame);
  state.designer.previewFrame = requestAnimationFrame(designerPreviewLoop);
  if (!state.map.config) await loadMapConfig();
  await switchDesignerMode(state.map.config?.configured ? "map" : "canvas");
}

function closeRouteDesigner() {
  cancelAnimationFrame(state.designer.previewFrame);
  state.designer.previewFrame = null;
  if (routeDesignerDialog.open) routeDesignerDialog.close();
}

async function loadMapConfig() {
  if (isStaticDeployment) {
    try {
      state.map.config = await rawApiRequest("./map-config.json");
    } catch {
      state.map.config = {
        provider: "baidu",
        configured: false,
        message: "无法读取地图配置。"
      };
    }
  } else {
    try {
      state.map.config = await rawApiRequest("/api/v1/map/config");
    } catch {
      try {
        state.map.config = await rawApiRequest("./map-config.json");
      } catch {
        state.map.config = {
          provider: "baidu",
          configured: false,
          message: "无法读取地图配置。"
        };
      }
    }
  }
  const mapTab = $("#designerMapTab");
  mapTab.title = state.map.config.configured
    ? "使用百度地图选择真实地点轨迹"
    : "需要配置百度地图 Web 端 AK";
  mapTab.classList.toggle("is-unconfigured", !state.map.config.configured);
  $(".map-beta", mapTab).textContent = state.map.config.configured
    ? "BETA"
    : "未配置";
  return state.map.config;
}

function loadBaiduMapApi(ak) {
  if (window.BMap) return Promise.resolve(window.BMap);
  if (state.map.loadPromise) return state.map.loadPromise;
  state.map.loadPromise = new Promise((resolve, reject) => {
    const callbackName = `__fitpathBaiduMapReady_${Date.now()}`;
    const script = document.createElement("script");
    const timeout = setTimeout(() => {
      delete window[callbackName];
      reject(new Error("百度地图加载超时"));
    }, 12000);
    window[callbackName] = () => {
      clearTimeout(timeout);
      delete window[callbackName];
      resolve(window.BMap);
    };
    script.src = `https://api.map.baidu.com/api?v=3.0&ak=${encodeURIComponent(
      ak
    )}&callback=${callbackName}`;
    script.async = true;
    script.onerror = () => {
      clearTimeout(timeout);
      delete window[callbackName];
      reject(new Error("百度地图脚本加载失败"));
    };
    document.head.appendChild(script);
  }).finally(() => {
    state.map.loadPromise = null;
  });
  return state.map.loadPromise;
}

function updateMapLocationCard(point, address = "") {
  if (!point) {
    $("#mapLocationName").textContent = "等待地图选点";
    $("#mapLocationCoords").textContent = "BD-09 坐标";
    return;
  }
  $("#mapLocationName").textContent =
    address || state.designer.locationAddress || "已选择地图位置";
  $("#mapLocationCoords").textContent = `${Number(point.lng).toFixed(
    5
  )}, ${Number(point.lat).toFixed(5)} · BD-09`;
}

function normalizeGeoPoints(geoPoints) {
  if (geoPoints.length === 0) return [];
  if (geoPoints.length === 1) return [[0.5, 0.5]];
  const lngs = geoPoints.map((point) => point.lng);
  const lats = geoPoints.map((point) => point.lat);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const lngRange = Math.max(0.000001, maxLng - minLng);
  const latRange = Math.max(0.000001, maxLat - minLat);
  return geoPoints.map((point) => [
    Number((0.08 + ((point.lng - minLng) / lngRange) * 0.84).toFixed(4)),
    Number((0.08 + ((maxLat - point.lat) / latRange) * 0.84).toFixed(4))
  ]);
}

function updateDesignerFromMap() {
  state.designer.points = normalizeGeoPoints(state.designer.geoPoints);
  state.designer.geoDirty = false;
  updateDesignerStats();
}

function addMapPoint(point) {
  if (!point) return false;
  if (state.designer.geoPoints.length >= 24) {
    showToast("地图路线最多支持 24 个节点。");
    return false;
  }
  state.designer.geoPoints.push({
    lng: Number(point.lng.toFixed(6)),
    lat: Number(point.lat.toFixed(6))
  });
  state.designer.locationAddress = "";
  updateMapLocationCard(point);
  reverseGeocodeMapPoint(point);
  updateDesignerFromMap();
  renderBaiduMapRoute(state.designer.geoPoints.length === 2);
  return true;
}

function addMapCenterPoint() {
  if (!state.map.instance || !window.BMap) {
    showToast("百度地图尚未就绪。");
    return;
  }
  const center = state.map.instance.getCenter();
  if (addMapPoint(center)) {
    showToast(`已添加第 ${state.designer.geoPoints.length} 个路点。`);
  }
}

function reverseGeocodeMapPoint(point) {
  if (!state.map.geocoder || !window.BMap) return;
  clearTimeout(state.map.geocodeTimer);
  const sequence = ++state.map.geocodeSequence;
  state.map.geocodeTimer = setTimeout(() => {
    state.map.geocoder.getLocation(point, (result) => {
      if (!result || sequence !== state.map.geocodeSequence) return;
      const address =
        result.address || result.business || "已选择地图位置";
      state.designer.locationAddress = address;
      state.designer.locationLabel = address;
      updateMapLocationCard(point, address);
    });
  }, 260);
}

function renderBaiduMapRoute(fitViewport = false) {
  if (!state.map.instance || !window.BMap) return;
  const map = state.map.instance;
  map.clearOverlays();
  state.map.markers = [];
  state.map.polyline = null;

  const points = state.designer.geoPoints.map(
    (point) => new window.BMap.Point(point.lng, point.lat)
  );
  if (points.length >= 2) {
    const routePoints =
      $("#customRouteLoop").checked && points.length > 2
        ? [...points, points[0]]
        : points;
    state.map.polyline = new window.BMap.Polyline(routePoints, {
      strokeColor: "#27e3ad",
      strokeWeight: 5,
      strokeOpacity: 0.92
    });
    map.addOverlay(state.map.polyline);
  }

  points.forEach((point, index) => {
    const marker = new window.BMap.Marker(point);
    marker.enableDragging();
    const label = new window.BMap.Label(
      index === 0 ? "起点" : `${index + 1}`,
      { offset: new window.BMap.Size(18, -12) }
    );
    label.setStyle({
      color: "#e9fff8",
      backgroundColor: "rgba(4, 24, 33, .88)",
      border: "1px solid rgba(97, 245, 193, .35)",
      borderRadius: "7px",
      padding: "3px 6px",
      fontSize: "10px"
    });
    marker.setLabel(label);
    marker.addEventListener("dragend", () => {
      state.map.suppressClickUntil = Date.now() + 300;
      const next = marker.getPosition();
      state.designer.geoPoints[index] = {
        lng: Number(next.lng.toFixed(6)),
        lat: Number(next.lat.toFixed(6))
      };
      updateDesignerFromMap();
      reverseGeocodeMapPoint(next);
      renderBaiduMapRoute(false);
    });
    map.addOverlay(marker);
    state.map.markers.push(marker);
  });

  if (points.length === 1) {
    map.centerAndZoom(points[0], 16);
    reverseGeocodeMapPoint(points[0]);
  }
  if (points.length > 1 && fitViewport) {
    map.setViewport(points, { margins: [68, 28, 100, 28] });
  }
}

async function initializeBaiduMap() {
  const container = $("#baiduMapContainer");
  if (state.map.initialized) {
    setTimeout(() => state.map.instance?.checkResize?.(), 60);
    renderBaiduMapRoute(true);
    return;
  }
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );
  const BMap = window.BMap;
  const fallbackPoint = state.designer.geoPoints[0];
  const center = fallbackPoint
    ? new BMap.Point(fallbackPoint.lng, fallbackPoint.lat)
    : new BMap.Point(116.397428, 39.90923);
  const map = new BMap.Map(container, { enableMapClick: true });
  map.centerAndZoom(center, fallbackPoint ? 16 : 12);
  map.enableScrollWheelZoom(true);
  map.enableDragging();
  map.enableInertialDragging?.();
  map.addControl(new BMap.NavigationControl());
  map.addControl(new BMap.ScaleControl());

  const interactiveSelector =
    "#designerMapTools, #mapLocationCard, .designer-stats, .BMap_stdMpCtrl, .BMap_cpyCtrl, .BMap_scaleCtrl, .BMap_Marker, .BMapLabel, .BMap_Label";
  container.addEventListener("pointerdown", (event) => {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      event.target.closest(interactiveSelector)
    ) {
      state.map.tapStart = null;
      return;
    }
    state.map.tapStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now()
    };
  }, true);
  container.addEventListener("pointermove", (event) => {
    const start = state.map.tapStart;
    if (!start || start.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) {
      state.map.tapStart = null;
    }
  }, true);
  container.addEventListener("click", (event) => {
    const start = state.map.tapStart;
    if (
      !start ||
      performance.now() - start.time > 650 ||
      event.target.closest(interactiveSelector)
    ) {
      return;
    }
    state.map.tapStart = null;
    if (Date.now() < (state.map.suppressClickUntil || 0)) return;
    const rect = container.getBoundingClientRect();
    const pixel = new BMap.Pixel(
      event.clientX - rect.left,
      event.clientY - rect.top
    );
    const point =
      typeof map.pixelToPoint === "function"
        ? map.pixelToPoint(pixel)
        : map.getCenter();
    addMapPoint(point);
  }, true);
  container.addEventListener("pointercancel", () => {
    state.map.tapStart = null;
  }, true);
  state.map.instance = map;
  state.map.geocoder = new BMap.Geocoder();
  state.map.initialized = true;
  renderBaiduMapRoute(true);
}

function showMapUnavailable(title, text) {
  $("#mapUnavailableTitle").textContent = title;
  $("#mapUnavailableText").textContent = text;
  $("#mapUnavailable").hidden = false;
  $("#mapLoading").hidden = true;
}

async function switchDesignerMode(mode) {
  if (!["canvas", "map"].includes(mode)) return;
  if (mode === "map" && !state.map.config) await loadMapConfig();
  if (state.designer.mode === "map" && mode === "canvas" && state.designer.geoPoints.length === 0) {
    state.designer.points = state.designer.canvasBackup.map((point) => [...point]);
  }
  if (mode === "map" && state.designer.geoPoints.length === 0) {
    state.designer.canvasBackup = state.designer.points.map((point) => [...point]);
    state.designer.points = [];
  }
  state.designer.mode = mode;
  const isMap = mode === "map";
  routeDesignerDialog.classList.toggle("is-map-mode", isMap);
  $(".designer-canvas-wrap").classList.toggle("is-map-mode", isMap);
  $("#designerCanvasTab").classList.toggle("is-selected", !isMap);
  $("#designerMapTab").classList.toggle("is-selected", isMap);
  $("#designerCanvasTab").setAttribute("aria-selected", String(!isMap));
  $("#designerMapTab").setAttribute("aria-selected", String(isMap));
  $("#designerCanvasHint").textContent = isMap
    ? "点击地图添加路点 · 至少 2 个后完成"
    : "点击添加 · 拖拽调整";
  $("#saveCustomRoute").textContent = isMap ? "完成路线" : "保存";
  $("#designerTipText").textContent = isMap
    ? "地图脚本、底图和地点反查由百度地图提供。开启“持续 GPS”后，运动过程仍为路径模拟，并持续采集、在明确授权后上传 GPS 轨迹。"
    : "保存后，运动点会按照这条路径实时移动并留下轨迹。路径节点本身不采集 GPS，可在“轨迹采集”中开启持续 GPS。";
  $("#baiduMapContainer").hidden = !isMap;
  $("#designerMapTools").hidden = !isMap;
  $("#mapLocationCard").hidden = !isMap;
  if (!isMap) {
    $("#mapUnavailable").hidden = true;
    $("#mapLoading").hidden = true;
    updateDesignerStats();
    return;
  }

  $("#mapUnavailable").hidden = true;
  if (!state.map.config?.configured) {
    showMapUnavailable(
      "百度地图尚未配置",
      "请在服务端 .env 中设置 BAIDU_MAP_AK，并在百度地图开放平台把当前域名加入白名单。"
    );
    state.designer.points = [];
    updateDesignerStats();
    return;
  }
  $("#mapLoading").hidden = false;
  state.map.runtimeAlert = "";
  try {
    await loadBaiduMapApi(state.map.config.ak);
    if (state.designer.mode !== "map") return;
    await initializeBaiduMap();
    if (state.map.runtimeAlert) throw new Error(state.map.runtimeAlert);
    $("#mapLoading").hidden = true;
    $("#mapUnavailable").hidden = true;
    $("#designerMapTools").hidden = false;
    $("#mapLocationCard").hidden = false;
    if (state.designer.geoPoints[0]) {
      updateMapLocationCard(
        state.designer.geoPoints[0],
        state.designer.locationAddress
      );
    }
    updateDesignerStats();
  } catch (error) {
    const detail = state.map.runtimeAlert || error.message;
    showMapUnavailable(
      "百度地图加载失败",
      `${detail}。请检查 AK 类型是否为浏览器端、Referer 白名单、HTTPS 和网络连接。`
    );
  }
}

function locateMapPosition() {
  if (!state.map.instance || !window.BMap) {
    showToast("百度地图尚未就绪。");
    return;
  }
  const button = $("#locateMapPosition");
  button.disabled = true;
  $("span", button).textContent = "定位中";
  const geolocation = new window.BMap.Geolocation();
  geolocation.getCurrentPosition(function (result) {
    button.disabled = false;
    $("span", button).textContent = "定位";
    if (geolocation.getStatus() !== window.BMAP_STATUS_SUCCESS) {
      showToast("定位失败，请检查定位权限或 HTTPS。");
      return;
    }
    state.map.instance.centerAndZoom(result.point, 17);
    if (state.designer.geoPoints.length === 0) {
      state.designer.geoPoints.push({
        lng: Number(result.point.lng.toFixed(6)),
        lat: Number(result.point.lat.toFixed(6))
      });
      updateDesignerFromMap();
      renderBaiduMapRoute();
    }
    reverseGeocodeMapPoint(result.point);
    updateMapLocationCard(result.point);
    showToast("已定位到当前位置，可点击地图继续添加路线节点。");
  }, { enableHighAccuracy: true });
}

function saveDesignerRoute() {
  if (state.designer.points.length < 2) return;
  const name =
    $("#customRouteNameInput").value.trim().slice(0, 20) || "我的自由路线";
  const closed = $("#customRouteLoop").checked;
  const hasGeoRoute =
    !state.designer.geoDirty &&
    state.designer.geoPoints.length >= 2;
  const center = state.map.instance?.getCenter?.();
  const geo = hasGeoRoute
    ? {
        provider: "baidu",
        points: state.designer.geoPoints.map((point) => ({
          lng: point.lng,
          lat: point.lat
        })),
        locationLabel:
          state.designer.locationLabel ||
          state.designer.locationAddress ||
          "百度地图自定义路线",
        address: state.designer.locationAddress || "",
        center: center
          ? {
              lng: Number(center.lng.toFixed(6)),
              lat: Number(center.lat.toFixed(6))
            }
          : {
              lng: state.designer.geoPoints[0].lng,
              lat: state.designer.geoPoints[0].lat
            }
      }
    : null;
  state.customRoute = {
    name,
    points: state.designer.points.map((point) => [...point]),
    closed,
    loopKm: geo
      ? Math.max(
          0.01,
          calculateGeographicDistance(state.designer.geoPoints, closed)
        )
      : calculateRouteLength(state.designer.points, closed),
    geo
  };
  persistCustomRoute();
  updateCustomRouteCard();
  selectPath("custom");
  closeRouteDesigner();
  showToast(
    geo
      ? `已保存百度地图路线「${name}」，将在实时运动中复现轨迹。`
      : `已保存「${name}」，运动路径将按节点实时生成。`
  );
}

function designerPointerPosition(event) {
  const rect = routeDesignerCanvas.getBoundingClientRect();
  return [
    Math.max(0.04, Math.min(0.96, (event.clientX - rect.left) / rect.width)),
    Math.max(0.04, Math.min(0.96, (event.clientY - rect.top) / rect.height))
  ];
}

function nearestDesignerPoint(position) {
  const rect = routeDesignerCanvas.getBoundingClientRect();
  const thresholdX = 20 / Math.max(1, rect.width);
  const thresholdY = 20 / Math.max(1, rect.height);
  let nearest = -1;
  let distance = Infinity;
  state.designer.points.forEach(([x, y], index) => {
    const normalizedDistance = Math.hypot(
      (position[0] - x) / thresholdX,
      (position[1] - y) / thresholdY
    );
    if (normalizedDistance < distance) {
      nearest = index;
      distance = normalizedDistance;
    }
  });
  return distance <= 1 ? nearest : -1;
}

function applyDesignerPreset(preset) {
  const presets = {
    loop: [
      [0.18, 0.5],
      [0.28, 0.22],
      [0.5, 0.14],
      [0.72, 0.22],
      [0.85, 0.5],
      [0.72, 0.78],
      [0.5, 0.87],
      [0.28, 0.78]
    ],
    curve: [
      [0.1, 0.72],
      [0.24, 0.35],
      [0.4, 0.24],
      [0.53, 0.52],
      [0.66, 0.75],
      [0.82, 0.56],
      [0.92, 0.26]
    ],
    zigzag: [
      [0.1, 0.72],
      [0.26, 0.28],
      [0.42, 0.7],
      [0.58, 0.28],
      [0.74, 0.7],
      [0.9, 0.3]
    ]
  };
  state.designer.points = presets[preset].map((point) => [...point]);
  state.designer.geoPoints = [];
  state.designer.geoDirty = true;
  state.designer.locationLabel = "";
  state.designer.locationAddress = "";
  $("#mapLocationCard").hidden = true;
  $("#customRouteLoop").checked = preset === "loop";
  updateDesignerStats();
}

function selectDuration(duration) {
  state.duration = Number(duration);
  $$("[data-duration]").forEach((button) => {
    const selected = Number(button.dataset.duration) === state.duration;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-checked", String(selected));
  });
}

function updateIntensity(value) {
  state.intensity = Number(value);
  const range = $("#intensityRange");
  const percent = ((state.intensity - 1) / 2) * 100;
  range.style.background = `linear-gradient(90deg, var(--mint) 0 ${percent}%, rgba(255,255,255,.12) ${percent}%)`;
  $("#intensityLabel").textContent = intensityMeta[state.intensity].label;
}

function updateConsent() {
  state.consent = $("#consentCheckbox").checked;
  $("#goToCamera").disabled =
    !state.consent ||
    (state.trackingMode === "gps" && !state.gpsConsent);
}

async function initializeFaceDetector() {
  if (!("FaceDetector" in window)) {
    state.detectorSupported = false;
    return false;
  }
  try {
    state.detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    state.detectorSupported = true;
    return true;
  } catch {
    state.detectorSupported = false;
    return false;
  }
}

function cameraErrorMessage(error) {
  if (!window.isSecureContext && !["localhost", "127.0.0.1"].includes(location.hostname)) {
    return "摄像头需要在 HTTPS 页面中开启。请部署到 HTTPS，或通过 localhost 调试。";
  }
  if (error?.name === "NotAllowedError") {
    return "摄像头权限被拒绝。请在浏览器地址栏的站点设置中重新允许摄像头。";
  }
  if (error?.name === "NotFoundError") {
    return "没有找到可用的前置摄像头。你仍可进入明确标注的演示模式。";
  }
  if (error?.name === "NotReadableError") {
    return "摄像头正被其他应用占用。关闭占用摄像头的应用后再试。";
  }
  return "浏览器未能启动摄像头，请检查权限或改用 HTTPS 打开。";
}

function showCameraError(error) {
  const box = $("#cameraError");
  box.hidden = false;
  $("#cameraErrorText").textContent = cameraErrorMessage(error);
  setCameraStatus("is-error", "摄像头不可用");
  $("#cameraPlaceholder").style.display = "flex";
  $("#cameraPlaceholder b").textContent = "需要摄像头权限";
  $("#cameraPlaceholder span").textContent = "你仍可选择仅体验路线与报告演示";
  $("#enableCamera span").textContent = "重新尝试开启";
}

function clearCameraError() {
  $("#cameraError").hidden = true;
  setCameraStatus("", "等待授权");
}

async function startCamera() {
  clearCameraError();
  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraError({ name: "NotSupportedError" });
    return;
  }
  if (!window.isSecureContext && !["localhost", "127.0.0.1"].includes(location.hostname)) {
    showCameraError({ name: "SecurityError" });
    return;
  }

  $("#enableCamera").disabled = true;
  $("#enableCamera span").textContent = "正在请求权限…";
  $("#cameraFrame").classList.add("is-scanning");
  setCameraStatus("", "正在连接镜头");

  try {
    stopCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 960 },
        frameRate: { ideal: 24, max: 30 }
      }
    });
    state.stream = stream;
    cameraVideo.srcObject = stream;
    await cameraVideo.play();
    state.cameraMode = "camera";
    state.cameraReady = true;
    $("#cameraPlaceholder").style.display = "none";
    $("#enableCamera span").textContent = "摄像头已开启";
    $("#enableCamera").disabled = true;
    $("#continueToRun").disabled = false;
    setCameraStatus("is-live", "镜头在线 · 本机处理");

    const hasDetector = await initializeFaceDetector();
    if (!hasDetector) {
      $("#cameraHint span:first-child").textContent = "浏览器未提供人脸检测";
      $("#cameraHint span:nth-child(2)").textContent = "镜头画面已就绪";
      setCameraStatus("is-live", "镜头在线 · 请保持正脸");
      $("#cameraTarget");
    }

    if (runVideo.srcObject !== stream) runVideo.srcObject = stream;
    if (state.faceTimer) clearInterval(state.faceTimer);
    state.faceTimer = setInterval(sampleCameraFrame, 720);
  } catch (error) {
    state.cameraMode = "none";
    state.cameraReady = false;
    $("#cameraFrame").classList.remove("is-scanning");
    $("#enableCamera").disabled = false;
    showCameraError(error);
  }
}

function stopCamera() {
  if (state.faceTimer) {
    clearInterval(state.faceTimer);
    state.faceTimer = null;
  }
  if (state.stream) {
    state.stream.getTracks().forEach((track) => track.stop());
  }
  state.stream = null;
  state.cameraReady = false;
  cameraVideo.srcObject = null;
  runVideo.srcObject = null;
  faceContext.clearRect(0, 0, faceCanvas.width, faceCanvas.height);
}

async function sampleCameraFrame() {
  if (!state.stream || cameraVideo.readyState < 2) return;
  const detector = state.detector;
  if (!detector) return;

  faceCanvas.width = cameraVideo.videoWidth || 640;
  faceCanvas.height = cameraVideo.videoHeight || 480;
  faceContext.clearRect(0, 0, faceCanvas.width, faceCanvas.height);

  try {
    const faces = await detector.detect(cameraVideo);
    const found = faces.length > 0;
    state.facePresent = found;
    state.faceSamples += 1;
    if (found) state.facePresentSamples += 1;

    $("#faceTarget").classList.toggle("is-detected", found);
    if (state.view === "camera") {
      setCameraStatus("is-live", found ? "已识别到人脸 · 保持自然" : "镜头在线 · 请看框内");
    }

    if (found && state.view === "run") {
      state.missingFaceTicks = 0;
      $("#runInsightText").textContent = ["肩颈放松，保持自然呼吸", "节奏稳定，注意脚掌落地点", "抬头看前方，手臂自然摆动"][
        Math.floor(currentElapsedSeconds() / 11) % 3
      ];
    } else if (state.view === "run") {
      state.missingFaceTicks += 1;
      if (state.missingFaceTicks >= 5) {
        $("#runInsightText").textContent = "请回到镜头内，训练计时仍在继续";
      }
    }

    if (found && faces[0]?.boundingBox) {
      const box = faces[0].boundingBox;
      const gradient = faceContext.createLinearGradient(box.x, box.y, box.x + box.width, box.y + box.height);
      gradient.addColorStop(0, "rgba(105, 245, 193, .95)");
      gradient.addColorStop(1, "rgba(202, 255, 112, .7)");
      faceContext.strokeStyle = gradient;
      faceContext.lineWidth = Math.max(3, faceCanvas.width / 220);
      faceContext.strokeRect(box.x, box.y, box.width, box.height);
      faceContext.fillStyle = "rgba(105, 245, 193, .08)";
      faceContext.fillRect(box.x, box.y, box.width, box.height);
    }
  } catch {
    state.detector = null;
    state.detectorSupported = false;
  }
}

function enterDemoCamera() {
  stopCamera();
  state.cameraMode = "demo";
  state.cameraReady = false;
  $("#cameraFrame").classList.remove("is-scanning");
  $("#cameraPlaceholder").style.display = "flex";
  $("#cameraPlaceholder b").textContent = "演示模式";
  $("#cameraPlaceholder span").textContent = "不采集人脸，报告会明确标注";
  $("#cameraError").hidden = true;
  setCameraStatus("", "演示模式 · 未启用镜头");
  $("#runCameraPlaceholder").textContent = "演示模式";
  $("#runCameraPlaceholder").style.display = "grid";
  $("#continueToRun").disabled = false;
  $("#enableCamera span").textContent = "改为开启摄像头";
  $("#enableCamera").disabled = false;
  showToast("已进入演示模式：不会采集人脸，也不会生成官方成绩。");
}

function prepareRunPreview() {
  $("#runCameraPlaceholder").style.display = state.cameraMode === "camera" ? "none" : "grid";
  if (state.stream) runVideo.srcObject = state.stream;
}

function enterRun() {
  prepareRunPreview();
  resetRunDisplay();
  setView("run");
  showToast("点击“开始跑步”后开始计时。");
}

function resetRunDisplay() {
  stopGpsTracking();
  state.runStatus = "idle";
  state.runStarting = false;
  state.elapsedMs = 0;
  state.lastFrameTime = null;
  state.lastRunDrawAt = 0;
  state.lastRunStatsAt = 0;
  state.runStartedAt = 0;
  state.runFinishAt = 0;
  state.steps = 0;
  state.stepTimes = [];
  state.gpsTrack = [];
  state.gpsError = "";
  $("#runDistance").innerHTML = "0.00 <small>km</small>";
  $("#runTime").textContent = "00:00";
  $("#runGoal").textContent = formatClock(state.duration);
  $("#runPathLabel").textContent = `${activityMeta[state.activityType].label} · ${
    selectedRouteMeta().name
  }`;
  $("#runPace").textContent = formatPace(
    activityMeta[state.activityType].pace[state.intensity]
  );
  $("#cadenceValue").textContent =
    activityMeta[state.activityType].cadence[state.intensity];
  $("#cadenceUnit").textContent = activityMeta[state.activityType].cadenceUnit;
  $("#sceneSourceLabel").textContent =
    state.selectedPath === "custom" && state.customRoute.geo
      ? "BAIDU MAP · REAL-TIME"
      : `${activityMeta[state.activityType].shortLabel} · REAL-TIME PATH`;
  $("#runLiveStatus").textContent = "等待开始";
  updateGpsLivePill();
  $("#runInsightText").textContent =
    state.selectedPath === "custom"
      ? "自定义路径已就绪，开始后轨迹将实时生成"
      : "肩颈放松，保持自然呼吸";
  $("#lapPill").textContent = "第 1 圈";
  $("#runProgressText").textContent = "0%";
  $("#runProgressBar").style.width = "0%";
  $("#startRun span").textContent = "开始跑步";
  $("#startRun").disabled = false;
  $("#startRun").classList.remove("is-paused");
  $("#pauseRun span").textContent = "暂停";
}

function stopStepSensor() {
  if (state.motionHandler) {
    window.removeEventListener("devicemotion", state.motionHandler);
    state.motionHandler = null;
  }
  state.sensorEnabled = false;
}

async function enableStepSensor() {
  if (!("DeviceMotionEvent" in window) || state.motionHandler) return;
  try {
    if (typeof DeviceMotionEvent.requestPermission === "function") {
      const permission = await DeviceMotionEvent.requestPermission();
      if (permission !== "granted") {
        showToast("未获得运动传感器权限，将使用演示步频。");
        return;
      }
    }
    state.motionHandler = (event) => {
      const acceleration = event.accelerationIncludingGravity;
      if (!acceleration) return;
      const magnitude = Math.hypot(acceleration.x || 0, acceleration.y || 0, acceleration.z || 0);
      state.motionFiltered = state.motionFiltered * 0.82 + magnitude * 0.18;
      const now = Date.now();
      const peak = magnitude - state.motionFiltered;
      if (peak > 1.45 && now - state.motionLastStepAt > 270) {
        state.motionLastStepAt = now;
        state.steps += 1;
        state.stepTimes.push(now);
        state.stepTimes = state.stepTimes.filter((time) => now - time < 20000);
      }
    };
    window.addEventListener("devicemotion", state.motionHandler, { passive: true });
    state.sensorEnabled = true;
    showToast("手机步频传感器已就绪。");
  } catch {
    showToast("设备未开放步频传感器，将使用演示步频。");
  }
}

async function startRun() {
  if (state.runStatus === "running") return;
  if (state.runStatus === "completed") return;
  if (state.runStarting) return;

  if (state.runStatus === "idle") {
    state.runStarting = true;
    startGpsTracking();
    $("#startRun").disabled = true;
    $("#startRun span").textContent = "建立安全会话…";
    await beginOfficialTrainingSession();
    state.runStarting = false;
    $("#startRun").disabled = false;
    state.runStartedAt = performance.now();
    state.lastFrameTime = performance.now();
    enableStepSensor();
    if (state.cameraMode === "camera") {
      startAmbientAudio();
    }
  } else if (state.runStatus === "paused") {
    state.lastFrameTime = performance.now();
  }

  state.runStatus = "running";
  $("#runLiveStatus").textContent = "路径实时生成中";
  $("#startRun span").textContent = "跑步中";
  $("#startRun").classList.remove("is-paused");
  $("#pauseRun span").textContent = "暂停";
  cancelAnimationFrame(state.animationFrame);
  state.animationFrame = requestAnimationFrame(runLoop);
}

function pauseRun(announce = true) {
  if (state.runStatus !== "running") return;
  state.runStatus = "paused";
  $("#runLiveStatus").textContent = "实时轨迹已暂停";
  $("#startRun span").textContent = "继续跑步";
  $("#startRun").classList.add("is-paused");
  $("#pauseRun span").textContent = "继续";
  if (announce) showToast("训练已暂停，配速和计时均已冻结。");
  stopAmbientAudio();
}

function runLoop(timestamp) {
  if (state.runStatus !== "running") return;
  if (state.lastFrameTime == null) state.lastFrameTime = timestamp;
  const delta = Math.min(250, timestamp - state.lastFrameTime);
  state.elapsedMs += delta;
  state.lastFrameTime = timestamp;

  if (timestamp - state.lastRunStatsAt >= 100 || state.lastRunStatsAt === 0) {
    state.lastRunStatsAt = timestamp;
    updateRunDisplay();
  }
  drawRunScene(timestamp);

  if (currentElapsedSeconds() >= state.duration) {
    finishSession(true);
    return;
  }
  state.animationFrame = requestAnimationFrame(runLoop);
}

function updateRunDisplay() {
  const progress = Math.min(1, currentElapsedSeconds() / state.duration);
  const distance = currentDistanceKm();
  const lap = Math.max(1, Math.ceil(distance / selectedRouteMeta().loopKm));
  const pace = currentPaceSeconds();
  const cadence = currentCadence();

  $("#runDistance").innerHTML = `${distance.toFixed(2)} <small>km</small>`;
  $("#runTime").textContent = formatClock(currentElapsedSeconds());
  $("#runPace").textContent = formatPace(pace);
  $("#cadenceValue").textContent = cadence;
  $("#lapPill").textContent = `第 ${lap} 圈`;
  $("#runProgressText").textContent = `${Math.round(progress * 100)}%`;
  $("#runProgressBar").style.width = `${progress * 100}%`;
  if (state.cameraMode !== "camera" || state.faceSamples === 0) {
    const routeMeta = selectedRouteMeta();
    const routeLoops = distance / routeMeta.loopKm;
    $("#runInsightText").textContent =
      state.runStatus === "running"
        ? `实时轨迹推进 ${routeLoops.toFixed(2)} 圈 · 路径由设备时间模拟`
        : state.selectedPath === "custom"
          ? "自定义路径已就绪，开始后轨迹将实时生成"
          : "肩颈放松，保持自然呼吸";
  }
}

function requestFinish() {
  if (state.runStatus === "idle") {
    showToast("还没有开始计时，可以返回上一层调整路线。");
    return;
  }
  if (currentElapsedSeconds() < 5) {
    finishConfirm.hidden = false;
    return;
  }
  finishConfirm.hidden = false;
}

async function finishSession(auto = false) {
  if (state.runStatus === "completed") return;
  if (!auto && state.runStatus === "idle") return;
  finishConfirm.hidden = true;
  if (state.runStatus === "running") {
    state.runStatus = "paused";
  }
  stopAmbientAudio();
  stopStepSensor();
  stopGpsTracking();
  cancelAnimationFrame(state.animationFrame);
  $("#runLiveStatus").textContent = "轨迹记录完成";

  const minimumSeconds = auto ? Math.max(1, state.duration) : Math.max(1, currentElapsedSeconds());
  if (minimumSeconds < 5 && !auto) {
    showToast("至少记录 5 秒，才能生成训练报告。");
    return;
  }

  const route = selectedRouteMeta();
  const paceAtEnd = activityMeta[state.activityType].pace[state.intensity];
  const distance = minimumSeconds / paceAtEnd;
  const cadence =
    state.sensorEnabled && state.steps > 5
      ? currentCadence()
      : activityMeta[state.activityType].cadence[state.intensity];
  const presenceRate =
    state.cameraMode === "camera" && state.faceSamples > 0
      ? Math.round((state.facePresentSamples / state.faceSamples) * 100)
      : null;
  const gpsEnabled = state.trackingMode === "gps";
  const gpsPoints = gpsEnabled ? sampleGpsTrack() : [];
  const gpsDistanceKm =
    gpsEnabled && state.gpsTrack.length > 1
      ? calculateGeographicDistance(state.gpsTrack, false)
      : 0;
  const gpsAccuracies = state.gpsTrack
    .map((point) => point.accuracy)
    .filter((value) => Number.isFinite(value))
    .sort((left, right) => left - right);

  state.finalReport = {
    schema: "fitpath.training-report/v1",
    id: `FP-${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}`,
    createdAt: new Date().toISOString(),
    status: "training_demonstration",
    disclaimer: "训练演示数据，不是体适能官方成绩。正式接入须获得平台授权并在服务端验证。",
    activity: state.activityType,
    route: {
      key: state.selectedPath,
      name: route.name,
      loopKm: route.loopKm,
      ...(state.selectedPath === "custom"
        ? {
            closed: state.customRoute.closed,
            pointCount: state.customRoute.points.length,
            points: state.customRoute.points.map(([x, y]) => [
              Number(x.toFixed(4)),
              Number(y.toFixed(4))
            ]),
            geo: state.customRoute.geo
          }
        : {})
    },
    metrics: {
      distanceMeters: Math.round(distance * 1000),
      durationSeconds: Math.round(minimumSeconds),
      averagePaceSecondsPerKm: Math.round(paceAtEnd),
      averageCadenceSpm: Math.round(cadence),
      cadenceSource: state.sensorEnabled && state.steps > 5 ? "device_motion_estimate" : "demo_estimate"
    },
    verification: {
      mode:
        state.cameraMode === "camera"
          ? state.faceSamples > 0
            ? "local_face_in_frame"
            : "camera_online_no_face_api"
          : "demo_without_camera",
      facePresenceRatePercent: presenceRate,
      identityStored: false,
      videoUploaded: false
    },
    gps: {
      mode: gpsEnabled ? "continuous" : "not_enabled",
      consentToUpload: gpsEnabled && state.gpsConsent,
      uploadStatus:
        gpsEnabled &&
        state.gpsConsent &&
        state.officialBridge.trainingSessionId
          ? "pending"
          : "local_only",
      actualPointCount: state.gpsTrack.length,
      includedPointCount: gpsPoints.length,
      distanceKm: gpsDistanceKm,
      medianAccuracyMeters: gpsAccuracies.length
        ? gpsAccuracies[Math.floor(gpsAccuracies.length / 2)]
        : null,
      error: state.gpsError || null,
      points: gpsPoints
    }
  };

  renderReport(state.finalReport);
  state.runStatus = "completed";
  setCameraPresencePreview();
  stopCamera();
  setView("report");
  await completeOfficialTrainingSession(state.finalReport);
}

function setCameraPresencePreview() {
  const report = state.finalReport;
  if (!report) return;
  const cameraVerified = report.verification.mode === "local_face_in_frame";
  const cameraOnline = report.verification.mode === "camera_online_no_face_api";
  const rate = report.verification.facePresenceRatePercent;
  $("#reportCameraTitle").textContent = cameraVerified
    ? "人脸在框检测完成"
    : cameraOnline
      ? "镜头在线 · 人脸 API 不可用"
      : "演示模式记录";
  if (cameraVerified && rate != null) {
    $("#reportCameraText").textContent = `本次采样中面部在框率 ${rate}%。未保存影像或身份模板。`;
  } else if (cameraOnline) {
    $("#reportCameraText").textContent = "已启用摄像头，但当前浏览器未提供人脸检测 API；不会声称已完成人脸识别。";
  } else {
    $("#reportCameraText").textContent = "本次未启用人脸采集，报告会保留演示模式标记。";
  }
}

function renderReport(report) {
  const duration = report.metrics.durationSeconds;
  const distance = report.metrics.distanceMeters / 1000;
  const laps = distance / report.route.loopKm;
  const pace = report.metrics.averagePaceSecondsPerKm;
  $("#reportDistance").innerHTML = `${distance.toFixed(2)} <small>km</small>`;
  $("#reportDuration").textContent = formatClock(duration);
  $("#reportPace").textContent = formatPace(pace);
  $("#reportCadence").textContent = report.metrics.averageCadenceSpm;
  $("#reportPathName").textContent = report.route.name;
  $("#reportLaps").textContent = `${laps.toFixed(1)} 圈`;
  const geoRoute = report.route.geo;
  $("#reportRouteLocation").textContent =
    geoRoute?.provider === "baidu"
      ? `百度地图 · ${geoRoute.address || geoRoute.locationLabel || "已选择地点"}`
      : report.gps?.mode === "continuous"
        ? "路径模拟 + 持续 GPS 采集"
        : "本地模拟路径 · 未采集 GPS";
  $("#reportRouteLocation").classList.toggle(
    "is-map",
    geoRoute?.provider === "baidu"
  );
  updateGpsSummary(report);
  $("#reportSubtitle").textContent =
    report.route.key === "custom"
      ? `一次 ${formatClock(duration)} 的${
          activityMeta[report.activity]?.label || "运动"
        }模拟，路径由自定义节点实时生成。`
      : `一次 ${formatClock(duration)} 的${
          activityMeta[report.activity]?.label || "运动"
        }模拟，节奏${
          state.intensity === 3 ? "充满挑战" : "稳定自然"
        }。`;
  if (report.verification.mode === "local_face_in_frame" && report.verification.facePresenceRatePercent != null) {
    $("#reportProvenance").textContent = `计时与路线由浏览器记录，步频来源为${
      report.metrics.cadenceSource === "device_motion_estimate" ? "手机运动传感器估算" : "演示配速"
    }。面部在框率 ${report.verification.facePresenceRatePercent}%，未保存人脸。此报告不是体适能官方成绩。`;
  } else if (report.verification.mode === "camera_online_no_face_api") {
    $("#reportProvenance").textContent = "计时与路线由浏览器记录；镜头在线，但浏览器未提供人脸检测 API，本次不得视为已完成人脸识别。";
  } else {
    $("#reportProvenance").textContent = "计时与路线由浏览器生成；步频为演示配速。它不是官方体测成绩，也不能直接绕过平台校验。";
  }
}

function updateGpsSummary(report) {
  const gps = report.gps;
  if (gps?.mode !== "continuous") {
    $("#reportGpsSummary").hidden = true;
    return;
  }
  $("#reportGpsSummary").hidden = false;
  const uploadText =
    gps.uploadStatus === "uploaded"
      ? "已上传到本服务端"
      : gps.uploadStatus === "upload_failed"
        ? "上传失败，仍保留在本地报告"
        : gps.consentToUpload
          ? "等待随训练报告上传"
          : "仅保存在本设备";
  $("#reportGpsSummary").textContent =
    gps.actualPointCount > 0
      ? `持续 GPS：${gps.actualPointCount} 个定位点 · 实测轨迹 ${Number(
          gps.distanceKm || 0
        ).toFixed(2)} km · 中位精度 ${
          gps.medianAccuracyMeters == null
            ? "未知"
            : `${Math.round(gps.medianAccuracyMeters)} m`
        } · ${uploadText}`
      : `持续 GPS 已开启，但本次未获得定位点${
          gps.error ? `：${gps.error}` : ""
        }`;
}

function buildShareText() {
  const report = state.finalReport;
  if (!report) return "步迹 FitPath 训练演示";
  return [
    "步迹 FitPath · 训练演示",
    `运动：${activityMeta[report.activity]?.label || "运动"}`,
    `路线：${report.route.name}`,
    `距离：${(report.metrics.distanceMeters / 1000).toFixed(2)} km`,
    `用时：${formatClock(report.metrics.durationSeconds)}`,
    `平均配速：${formatPace(report.metrics.averagePaceSecondsPerKm)} / km`,
    `平均步频：${report.metrics.averageCadenceSpm} 步/分钟`,
    ...(report.officialBridge?.submissionStatus
      ? [`官方桥接状态：${report.officialBridge.submissionStatus}`]
      : []),
    "说明：训练演示数据，不是体适能官方成绩。"
  ].join("\n");
}

async function copyReport() {
  if (!state.finalReport) {
    showToast("请先完成一次训练。");
    return;
  }
  try {
    await navigator.clipboard.writeText(buildShareText());
    showToast("训练摘要已复制。");
  } catch {
    showToast("浏览器未允许复制，请使用 JSON 导出。");
  }
}

function downloadReport() {
  if (!state.finalReport) return;
  const blob = new Blob([JSON.stringify(state.finalReport, null, 2)], {
    type: "application/json;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${state.finalReport.id}.json`;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  showToast("已导出报告。请经官方授权流程提交，勿直接冒充官方记录。");
}

function startAmbientAudio() {
  if (state.audioContext) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const context = new AudioCtx();
    const gain = context.createGain();
    gain.gain.value = 0.018;
    const oscillator = context.createOscillator();
    const pulse = context.createOscillator();
    const pulseGain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 74;
    pulse.type = "sine";
    pulse.frequency.value = 148;
    pulseGain.gain.value = 0.25;
    pulse.connect(pulseGain);
    pulseGain.connect(gain);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    pulse.start();
    state.audioContext = context;
    state.audioNodes = { gain, oscillator, pulse };
  } catch {
    state.audioContext = null;
  }
}

function stopAmbientAudio() {
  if (!state.audioContext) return;
  try {
    state.audioNodes?.oscillator.stop();
    state.audioNodes?.pulse.stop();
    state.audioContext.close();
  } catch {
    // Audio may already be closed.
  }
  state.audioContext = null;
  state.audioNodes = null;
}

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const context = canvas.getContext("2d");
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { context, width: rect.width, height: rect.height, dpr };
}

function getRouteForCurrentPath() {
  if (state.selectedPath === "track") return trackRoute;
  if (state.selectedPath === "custom") {
    return state.customRoute.closed
      ? [...state.customRoute.points, state.customRoute.points[0]]
      : state.customRoute.points;
  }
  return campusRoute;
}

function routePoints(width, height, padding = 12) {
  return getRouteForCurrentPath().map(([x, y]) => [
    padding + x * (width - padding * 2),
    padding + y * (height - padding * 2)
  ]);
}

function createSmoothPath(context, points) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midpointX = (current[0] + next[0]) / 2;
    const midpointY = (current[1] + next[1]) / 2;
    context.quadraticCurveTo(current[0], current[1], midpointX, midpointY);
  }
  const final = points[points.length - 1];
  context.lineTo(final[0], final[1]);
}

function pointAlongRoute(points, progress) {
  const clamped = ((progress % 1) + 1) % 1;
  const lengths = [];
  let total = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const dx = points[index + 1][0] - points[index][0];
    const dy = points[index + 1][1] - points[index][1];
    const length = Math.hypot(dx, dy);
    lengths.push(length);
    total += length;
  }
  let target = clamped * total;
  for (let index = 0; index < lengths.length; index += 1) {
    if (target <= lengths[index]) {
      const ratio = target / Math.max(1, lengths[index]);
      return [
        points[index][0] + (points[index + 1][0] - points[index][0]) * ratio,
        points[index][1] + (points[index + 1][1] - points[index][1]) * ratio
      ];
    }
    target -= lengths[index];
  }
  return points[points.length - 1];
}

function drawHomeRoute() {
  const canvas = $("#homeRouteCanvas");
  if (!canvas || !canvas.getBoundingClientRect().width) return;
  const { context, width, height } = setupCanvas(canvas);
  context.clearRect(0, 0, width, height);

  const glow = context.createRadialGradient(width * 0.62, height * 0.42, 2, width * 0.62, height * 0.42, width * 0.6);
  glow.addColorStop(0, "rgba(73, 233, 184, .13)");
  glow.addColorStop(1, "rgba(73, 233, 184, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  const points = routePoints(width, height, 18);
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  createSmoothPath(context, points);
  context.strokeStyle = "rgba(102, 247, 198, .09)";
  context.lineWidth = 13;
  context.stroke();

  createSmoothPath(context, points);
  const lineGradient = context.createLinearGradient(0, 0, width, height);
  lineGradient.addColorStop(0, "rgba(84, 161, 173, .28)");
  lineGradient.addColorStop(0.46, "rgba(95, 240, 194, .67)");
  lineGradient.addColorStop(1, "rgba(199, 255, 111, .55)");
  context.strokeStyle = lineGradient;
  context.lineWidth = 1.7;
  context.setLineDash([3, 5]);
  context.stroke();
  context.setLineDash([]);

  points.forEach(([x, y], index) => {
    if (index === 0 || index === points.length - 1) return;
    context.beginPath();
    context.arc(x, y, 2.1, 0, Math.PI * 2);
    context.fillStyle = "rgba(193, 255, 231, .75)";
    context.fill();
  });

  const [startX, startY] = points[0];
  context.beginPath();
  context.arc(startX, startY, 4.2, 0, Math.PI * 2);
  context.fillStyle = "#6af5c1";
  context.fill();
  context.beginPath();
  context.arc(startX, startY, 9, 0, Math.PI * 2);
  context.strokeStyle = "rgba(106, 245, 193, .19)";
  context.lineWidth = 2;
  context.stroke();
  context.restore();
}

function drawRunScene(timestamp = performance.now()) {
  const canvas = $("#runCanvas");
  if (!canvas || state.view !== "run") return;
  if (
    state.runStatus === "running" &&
    timestamp - state.lastRunDrawAt < 32
  ) {
    return;
  }
  state.lastRunDrawAt = timestamp;
  const { context, width, height } = setupCanvas(canvas);
  const routeMeta = selectedRouteMeta();
  const lapProgress =
    ((currentDistanceKm() / Math.max(0.01, routeMeta.loopKm)) % 1 + 1) % 1;
  const time = timestamp / 1000;
  const speed = state.runStatus === "running" ? 1 : 0.08;

  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "#113b48");
  background.addColorStop(0.44, "#0a2634");
  background.addColorStop(1, "#061520");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const horizon = height * 0.35;
  const skyGlow = context.createRadialGradient(width * 0.72, horizon * 0.7, 2, width * 0.72, horizon * 0.7, width * 0.58);
  skyGlow.addColorStop(0, "rgba(74, 228, 190, .17)");
  skyGlow.addColorStop(0.45, "rgba(40, 142, 158, .08)");
  skyGlow.addColorStop(1, "rgba(7, 24, 35, 0)");
  context.fillStyle = skyGlow;
  context.fillRect(0, 0, width, height * 0.7);

  starSeed.forEach((star) => {
    const drift = ((star.x + (time * 0.004 * speed)) % 1) * width;
    const twinkle = 0.32 + Math.sin(time * 1.8 + star.phase) * 0.2;
    context.beginPath();
    context.arc(drift, star.y * horizon * 0.78, star.size, 0, Math.PI * 2);
    context.fillStyle = `rgba(198, 255, 235, ${twinkle})`;
    context.fill();
  });

  drawDistantCity(context, width, horizon, time * speed);

  context.save();
  context.strokeStyle = "rgba(112, 226, 195, .075)";
  context.lineWidth = 1;
  for (let index = -5; index <= 5; index += 1) {
    context.beginPath();
    context.moveTo(width / 2 + index * 13, horizon);
    context.lineTo(width / 2 + index * 69, height);
    context.stroke();
  }
  for (let index = 0; index < 8; index += 1) {
    const ratio = index / 8;
    const y = horizon + Math.pow(ratio, 1.8) * (height - horizon);
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.restore();

  drawTrackRibbon(context, width, height, lapProgress, time);
  drawRunner(context, width, height, lapProgress, time, speed);

  if (state.runStatus === "running") {
    context.save();
    context.strokeStyle = "rgba(115, 248, 204, .14)";
    context.lineWidth = 1;
    for (let index = 0; index < 6; index += 1) {
      const y = height * 0.47 + ((index * 41 + time * 60 * speed) % (height * 0.4));
      const side = index % 2 === 0 ? 1 : -1;
      const startX = side === 1 ? width * 0.82 : width * 0.18;
      context.beginPath();
      context.moveTo(startX, y);
      context.lineTo(startX + side * (16 + index * 3), y + 6);
      context.stroke();
    }
    context.restore();
  }

  const vignette = context.createRadialGradient(width / 2, height * 0.48, height * 0.15, width / 2, height * 0.48, width * 0.75);
  vignette.addColorStop(0, "rgba(1, 10, 15, 0)");
  vignette.addColorStop(1, "rgba(1, 8, 13, .56)");
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

function drawDistantCity(context, width, horizon, time) {
  const layers = [
    { color: "#0c2d38", baseline: horizon - 6, height: 40, step: 34, offset: (time * 1.2) % 34 },
    { color: "#0a242f", baseline: horizon + 3, height: 28, step: 25, offset: (time * 2) % 25 }
  ];
  layers.forEach((layer, layerIndex) => {
    context.fillStyle = layer.color;
    for (let x = -60 - layer.offset; x < width + 60; x += layer.step) {
      const index = Math.round(x + layer.offset);
      const h = layer.height * (0.45 + ((Math.abs(index * 13 + layerIndex * 17) % 70) / 100));
      context.fillRect(x, layer.baseline - h, layer.step - 6, h + 8);
      context.fillStyle = "rgba(126, 247, 208, .16)";
      context.fillRect(x + 5, layer.baseline - h + 7, 2, 2);
      context.fillRect(x + 11, layer.baseline - h + 15, 2, 2);
      context.fillStyle = layer.color;
    }
  });
}

function drawTrackRibbon(context, width, height, progress, time) {
  const points = routePoints(width * 0.92, height * 0.54, 26).map(([x, y]) => [
    x + width * 0.04,
    y + height * 0.29
  ]);

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  createSmoothPath(context, points);
  context.strokeStyle = "rgba(3, 17, 24, .82)";
  context.lineWidth = 19;
  context.stroke();

  createSmoothPath(context, points);
  context.strokeStyle = "rgba(89, 244, 195, .09)";
  context.lineWidth = 12;
  context.stroke();

  createSmoothPath(context, points);
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "rgba(78, 200, 179, .5)");
  gradient.addColorStop(0.55, "rgba(105, 245, 193, .8)");
  gradient.addColorStop(1, "rgba(203, 255, 112, .72)");
  context.strokeStyle = gradient;
  context.lineWidth = 2;
  context.setLineDash([5, 7]);
  context.lineDashOffset = -time * 12;
  context.stroke();
  context.setLineDash([]);

  const completedPoint = pointAlongRoute(points, progress);
  createSmoothPath(context, points);
  context.strokeStyle = "rgba(105, 245, 193, .72)";
  context.lineWidth = 3.2;
  context.setLineDash([points.length * progress * 60, 9999]);
  context.stroke();
  context.setLineDash([]);

  points.forEach(([x, y], index) => {
    if (index % 2 !== 0 || index === points.length - 1) return;
    context.beginPath();
    context.arc(x, y, 2.6, 0, Math.PI * 2);
    context.fillStyle = "rgba(198, 255, 232, .8)";
    context.fill();
    context.beginPath();
    context.arc(x, y, 7, 0, Math.PI * 2);
    context.strokeStyle = "rgba(105, 245, 193, .13)";
    context.lineWidth = 1;
    context.stroke();
  });

  context.beginPath();
  context.arc(completedPoint[0], completedPoint[1], 16, 0, Math.PI * 2);
  context.fillStyle = "rgba(105, 245, 193, .08)";
  context.fill();
  context.restore();
}

function drawRunner(context, width, height, progress, time, speed) {
  const points = routePoints(width * 0.92, height * 0.54, 26).map(([x, y]) => [
    x + width * 0.04,
    y + height * 0.29
  ]);
  const [x, y] = pointAlongRoute(points, progress);
  const bob = Math.sin(time * 8.5) * 2.2 * speed;
  const glow = context.createRadialGradient(x, y + bob, 0, x, y + bob, 34);
  glow.addColorStop(0, "rgba(202, 255, 112, .62)");
  glow.addColorStop(0.22, "rgba(105, 245, 193, .28)");
  glow.addColorStop(1, "rgba(105, 245, 193, 0)");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y + bob, 34, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.arc(x, y + bob, 6.5, 0, Math.PI * 2);
  context.fillStyle = "#d7ff92";
  context.fill();
  context.lineWidth = 2.5;
  context.strokeStyle = "#091c26";
  context.stroke();

  context.save();
  context.translate(x, y + bob);
  context.strokeStyle = "rgba(218, 255, 239, .9)";
  context.fillStyle = "rgba(218, 255, 239, .9)";
  context.lineWidth = 2;
  context.lineCap = "round";
  context.beginPath();
  context.arc(0, -17, 3.1, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.moveTo(0, -13);
  context.lineTo(0, -2);
  context.lineTo(6, 6);
  context.moveTo(0, -3);
  context.lineTo(-6, 5);
  context.moveTo(0, -9);
  context.lineTo(7, -5);
  context.moveTo(0, -8);
  context.lineTo(-6, -12);
  context.stroke();
  context.restore();

  context.font = `600 ${Math.max(8, width * 0.024)}px "Microsoft YaHei", sans-serif`;
  context.fillStyle = "rgba(226, 255, 244, .8)";
  context.fillText("YOU", x + 10, y - 13 + bob);
}

function drawReportMap() {
  const canvas = $("#reportMapCanvas");
  if (!canvas || state.view !== "report") return;
  const { context, width, height } = setupCanvas(canvas);
  context.clearRect(0, 0, width, height);

  const points = routePoints(width, height, 18);
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  createSmoothPath(context, points);
  context.strokeStyle = "rgba(93, 235, 194, .08)";
  context.lineWidth = 11;
  context.stroke();

  createSmoothPath(context, points);
  const gradient = context.createLinearGradient(0, height, width, 0);
  gradient.addColorStop(0, "rgba(54, 205, 222, .35)");
  gradient.addColorStop(0.55, "rgba(105, 245, 193, .95)");
  gradient.addColorStop(1, "rgba(203, 255, 112, .8)");
  context.strokeStyle = gradient;
  context.lineWidth = 2.5;
  context.setLineDash([5, 3]);
  context.stroke();
  context.setLineDash([]);

  const start = points[0];
  const end = points[points.length - 1];
  context.beginPath();
  context.arc(start[0], start[1], 4, 0, Math.PI * 2);
  context.fillStyle = "#6af5c1";
  context.fill();
  context.beginPath();
  context.arc(end[0], end[1], 5, 0, Math.PI * 2);
  context.fillStyle = "#071827";
  context.fill();
  context.strokeStyle = "#cbff70";
  context.lineWidth = 2;
  context.stroke();

  context.font = `600 ${Math.max(7, width * 0.025)}px "Microsoft YaHei", sans-serif`;
  context.fillStyle = "rgba(166, 194, 193, .8)";
  context.fillText("START", start[0] + 8, start[1] + 13);
  context.fillText("FINISH", Math.min(width - 41, end[0] + 9), Math.max(11, end[1] - 7));
  context.restore();
}

function openIntegration() {
  if (typeof integrationDialog.showModal === "function") {
    integrationDialog.showModal();
  }
}

function closeIntegration() {
  integrationDialog.close();
}

function bindEvents() {
  document.addEventListener("click", (event) => {
    const go = event.target.closest("[data-go]");
    if (go) {
      event.preventDefault();
      goToView(go.dataset.go);
      return;
    }
    const integration = event.target.closest("[data-open-integration]");
    if (integration) {
      event.preventDefault();
      openIntegration();
    }
  });

  $$(".path-card").forEach((card) => {
    card.addEventListener("click", () => {
      if (card.dataset.path === "custom") {
        openRouteDesigner();
        return;
      }
      selectPath(card.dataset.path);
    });
  });

  $$("[data-activity]").forEach((button) => {
    button.addEventListener("click", () => selectActivity(button.dataset.activity));
  });

  $$("[data-tracking-mode]").forEach((button) => {
    button.addEventListener("click", () =>
      selectTrackingMode(button.dataset.trackingMode)
    );
  });

  $$("[data-duration]").forEach((button) => {
    button.addEventListener("click", () => selectDuration(button.dataset.duration));
  });

  $("#closeDesigner").addEventListener("click", closeRouteDesigner);
  $("#saveCustomRoute").addEventListener("click", saveDesignerRoute);
  $("#designerCanvasTab").addEventListener("click", () => switchDesignerMode("canvas"));
  $("#designerMapTab").addEventListener("click", () => switchDesignerMode("map"));
  $("#switchToCanvasMode").addEventListener("click", () => switchDesignerMode("canvas"));
  $("#locateMapPosition").addEventListener("click", locateMapPosition);
  $("#addCenterMapPoint").addEventListener("click", addMapCenterPoint);
  $("#undoRoutePoint").addEventListener("click", () => {
    if (state.designer.mode === "map") {
      state.designer.geoPoints.pop();
      updateDesignerFromMap();
      renderBaiduMapRoute();
    } else {
      state.designer.points.pop();
      state.designer.geoPoints = [];
      state.designer.geoDirty = true;
      state.designer.locationAddress = "";
      $("#mapLocationCard").hidden = true;
    }
    updateDesignerStats();
  });
  $("#clearRoutePoints").addEventListener("click", () => {
    state.designer.points = [];
    state.designer.geoPoints = [];
    state.designer.geoDirty = state.designer.mode === "canvas";
    state.designer.locationLabel = "";
    state.designer.locationAddress = "";
    $("#mapLocationCard").hidden = true;
    renderBaiduMapRoute();
    state.designer.draggingIndex = -1;
    updateDesignerStats();
  });
  $$("[data-route-preset]").forEach((button) => {
    button.addEventListener("click", () => applyDesignerPreset(button.dataset.routePreset));
  });
  $("#customRouteLoop").addEventListener("change", updateDesignerStats);

  routeDesignerCanvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const position = designerPointerPosition(event);
    const nearest = nearestDesignerPoint(position);
    if (nearest >= 0) {
      state.designer.draggingIndex = nearest;
    } else if (state.designer.points.length < 24) {
      state.designer.points.push(position);
      state.designer.draggingIndex = state.designer.points.length - 1;
    } else {
      showToast("最多支持 24 个路径节点。");
    }
    state.designer.geoPoints = [];
    state.designer.geoDirty = true;
    state.designer.locationAddress = "";
    $("#mapLocationCard").hidden = true;
    routeDesignerCanvas.setPointerCapture?.(event.pointerId);
    updateDesignerStats();
  });
  routeDesignerCanvas.addEventListener("pointermove", (event) => {
    if (state.designer.draggingIndex < 0) return;
    event.preventDefault();
    state.designer.points[state.designer.draggingIndex] =
      designerPointerPosition(event);
    state.designer.geoDirty = true;
    updateDesignerStats();
  });
  const finishDesignerDrag = (event) => {
    state.designer.draggingIndex = -1;
    routeDesignerCanvas.releasePointerCapture?.(event.pointerId);
    updateDesignerStats();
  };
  routeDesignerCanvas.addEventListener("pointerup", finishDesignerDrag);
  routeDesignerCanvas.addEventListener("pointercancel", finishDesignerDrag);
  routeDesignerDialog.addEventListener("click", (event) => {
    if (event.target === routeDesignerDialog) closeRouteDesigner();
  });
  routeDesignerDialog.addEventListener("close", () => {
    cancelAnimationFrame(state.designer.previewFrame);
    state.designer.previewFrame = null;
  });

  $("#intensityRange").addEventListener("input", (event) => updateIntensity(event.target.value));
  $("#consentCheckbox").addEventListener("change", updateConsent);
  $("#gpsConsentCheckbox").addEventListener("change", updateGpsConsent);

  $("#goToCamera").addEventListener("click", async () => {
    if (!state.consent) {
      showToast("请先确认数据使用说明。");
      return;
    }
    setView("camera");
    await startCamera();
  });

  $("#enableCamera").addEventListener("click", startCamera);
  $("#continueToRun").addEventListener("click", () => {
    if (!state.cameraReady && state.cameraMode !== "demo") {
      showToast("请先开启摄像头，或选择演示模式。");
      return;
    }
    enterRun();
  });
  $("#demoCamera").addEventListener("click", enterDemoCamera);

  $("#startRun").addEventListener("click", startRun);
  $("#pauseRun").addEventListener("click", () => {
    if (state.runStatus === "running") pauseRun();
    else if (state.runStatus === "paused") startRun();
  });
  $("#finishRun").addEventListener("click", requestFinish);
  $("#runBack").addEventListener("click", requestFinish);
  $("#cancelFinish").addEventListener("click", () => {
    finishConfirm.hidden = true;
  });
  $("#confirmFinish").addEventListener("click", () => finishSession(false));

  $("#downloadReport").addEventListener("click", downloadReport);
  $("#copyReportTop").addEventListener("click", copyReport);
  $("#officialConsent").addEventListener("change", refreshOfficialSubmitUI);
  $("#submitOfficial").addEventListener("click", submitOfficialRecord);
  $("#closeDialog").addEventListener("click", closeIntegration);
  $("#dialogDone").addEventListener("click", closeIntegration);

  integrationDialog.addEventListener("click", (event) => {
    if (event.target === integrationDialog) closeIntegration();
  });

  $("#soundToggle").addEventListener("click", () => {
    showToast("环境音将在开始跑步后出现，可随时暂停。");
  });
  $('[aria-label="打开菜单"]').addEventListener("click", () => {
    showToast("当前原型只开放训练主流程。");
  });
  $('[aria-label="个人中心"]').addEventListener("click", () => {
    showToast("个人资料与历史记录将在正式版本接入账号系统后开放。");
  });
  $("#runSoundToggle").addEventListener("click", () => {
    if (state.audioContext) {
      stopAmbientAudio();
      showToast("环境音已关闭。");
    } else {
      startAmbientAudio();
      showToast("环境音已开启。");
    }
  });

  window.addEventListener("resize", () => {
    if (state.view === "home") drawHomeRoute();
    if (state.view === "run") drawRunScene();
    if (state.view === "report") drawReportMap();
  });

  window.addEventListener("beforeunload", () => {
    stopCamera();
    stopAmbientAudio();
    stopGpsTracking();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.runStatus === "running") {
      pauseRun(false);
      showToast("页面切到后台，训练已暂停。");
    }
  });
}

function init() {
  updateSystemTime();
  setInterval(updateSystemTime, 30000);
  installMapAlertBridge();
  updateIntensity(2);
  selectActivity("run");
  selectTrackingMode("simulation");
  loadSavedCustomRoute();
  updateConsent();
  bindEvents();
  loadIntegrationStatus();
  loadMapConfig();

  const hash = location.hash.replace("#", "");
  if (["home", "setup"].includes(hash)) {
    setView(hash, { updateHash: false });
  } else {
    setView("home", { updateHash: false });
  }

  requestAnimationFrame(drawHomeRoute);
}

init();
