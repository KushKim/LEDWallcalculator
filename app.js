const widthInput = document.querySelector("#wall-width");
const heightInput = document.querySelector("#wall-height");
const checkerboard = document.querySelector("#checkerboard");
const checkerboardContext = checkerboard.getContext("2d");
const panelOptions = document.querySelectorAll('input[name="panel-size"]');
const catalogSelect = document.querySelector("#material-select");
const materialQuantityInput = document.querySelector("#material-quantity");
const addMaterialButton = document.querySelector("#add-material-button");
const catalogForm = document.querySelector("#catalog-form");
const catalogSubmitButton = document.querySelector("#catalog-submit");
const catalogCancelButton = document.querySelector("#catalog-cancel");
const catalogQuantityType = document.querySelector("#catalog-quantity-type");
const loginForm = document.querySelector("#login-form");
const logoutButton = document.querySelector("#logout-button");
const dbStatus = document.querySelector("#db-status");
const databaseHelp = document.querySelector("#database-help");
const accessScreen = document.querySelector("#access-screen");
const appContent = document.querySelector("#app-content");
const sessionLabel = document.querySelector("#session-label");
const projectDialog = document.querySelector("#project-dialog");
const projectHistoryDialog = document.querySelector("#project-history-dialog");
const projectStatus = document.querySelector("#project-status");
const activeProjectLabel = document.querySelector("#active-project-label");
const reloadLatestButton = document.querySelector("#reload-latest-project");
const loadMoreProjectsButton = document.querySelector("#load-more-projects");
const projectHistoryList = document.querySelector("#project-history-list");
const projectHistoryDescription = document.querySelector("#project-history-description");
const projectSearchInput = document.querySelector("#project-search");
const projectDateFilter = document.querySelector("#project-date-filter");
const projectContactFilter = document.querySelector("#project-contact-filter");
const projectBrowserList = document.querySelector("#project-browser-list");
const deletedProjectsButton = document.querySelector("#toggle-deleted-projects");
const projectListMode = document.querySelector("#project-list-mode");
const materialSearchInput = document.querySelector("#material-search");
const materialCategoryFilter = document.querySelector("#material-category-filter");
const adminPanel = document.querySelector("#admin-panel");
const roleUserList = document.querySelector("#role-user-list");
const exportBackupButton = document.querySelector("#export-backup-button");
const importBackupButton = document.querySelector("#import-backup-button");
const backupFileInput = document.querySelector("#backup-file");
const projectControls = [
  "#new-project-button",
  "#open-project-browser-button",
  "#save-project-button",
].map((selector) => document.querySelector(selector));

const BOX_CAPACITY = 10;
const MAX_DIMENSION = 100;
const SUPABASE_CONFIG = window.APP_CONFIG ?? {};

let currentCalculation = null;
let accessToken = null;
let currentUser = null;
let currentRole = null;
let catalogMaterials = [];
let controllerModels = [];
let inventoryItems = [];
let projectEquipment = [];
let selectedControllerModelId = "";
let selectedMaterials = [];
let editingMaterialId = null;
let savedProjects = [];
let deletedProjects = [];
let savedProjectTotal = 0;
let deletedProjectTotal = 0;
let projectRequestSequence = 0;
let projectLoading = false;
let activeProjectId = null;
let activeProjectVersion = null;
let equipmentRequestSequence = 0;
let showingDeletedProjects = false;
let conflictProjectId = null;
let loadingRoleForUser = null;
let loadedDataForUser = null;
let handlingExpiredSession = false;
let checkerboardZoom = 1;
let checkerboardPan = { x: 0, y: 0 };
let checkerboardDrag = null;
let supabaseRequest = async () => {
  throw new Error("Supabase 연결 모듈을 불러오지 못했습니다.");
};
const PROJECT_PAGE_SIZE = 30;
const { formatNumber, formatMeters } = window.AppUtils;

if (window.AppApi) {
  supabaseRequest = window.AppApi.request;
}
const projectApi = window.createProjectsApi(supabaseRequest);
const materialsApi = window.createMaterialsApi(supabaseRequest);
const historyApi = window.createHistoryApi(supabaseRequest);
const inventoryApi = window.Inventory.createInventoryApi(supabaseRequest);
const controllerApi = window.createControllerApi(supabaseRequest);
const roleApi = window.createRolesApi(supabaseRequest);
const backupApi = window.Backup.createBackupApi(supabaseRequest);

function isAdmin() {
  return currentRole === "admin";
}

function setDbStatus(message, state = "neutral") {
  dbStatus.textContent = message;
  dbStatus.dataset.state = state;
}

function setProjectStatus(message, state = "neutral") {
  projectStatus.textContent = message;
  projectStatus.dataset.state = state;
}

function isSupabaseConfigured() {
  if (typeof SUPABASE_CONFIG.supabaseUrl !== "string" || typeof SUPABASE_CONFIG.supabaseAnonKey !== "string") {
    return false;
  }

  try {
    const url = new URL(SUPABASE_CONFIG.supabaseUrl);
    return url.protocol === "https:"
      && SUPABASE_CONFIG.supabaseAnonKey.trim().length > 0
      && Boolean(window.AppAuth)
      && Boolean(window.AppApi);
  } catch {
    return false;
  }
}

function applyCheckerboardView() {
  checkerboard.style.transform = `translate(${checkerboardPan.x}px, ${checkerboardPan.y}px) scale(${checkerboardZoom})`;
  const resetButton = document.querySelector("#checkerboard-reset");
  if (resetButton) resetButton.textContent = `${Math.round(checkerboardZoom * 100)}%`;
}

function setCheckerboardZoom(nextZoom) {
  checkerboardZoom = Math.max(0.5, Math.min(4, nextZoom));
  applyCheckerboardView();
}

function resetCheckerboardView() {
  checkerboardZoom = 1;
  checkerboardPan = { x: 0, y: 0 };
  applyCheckerboardView();
}

function updateCheckerboard(columns, rows, panelAspectRatio) {
  const maxWidth = 560;
  const maxHeight = 260;
  const isMixed = currentCalculation?.panelType === "mixed";
  const standardRows = isMixed ? (currentCalculation.standardRows || 0) : rows;
  const squareRows = isMixed ? (currentCalculation.squareRows || 0) : 0;
  const smallCellHeight = isMixed
    ? Math.max(1, Math.min(maxWidth / columns, maxHeight / (standardRows * 2 + squareRows)))
    : Math.max(1, Math.min(maxWidth / (columns * panelAspectRatio), maxHeight / rows));
  const cellWidth = isMixed ? smallCellHeight : smallCellHeight * panelAspectRatio;
  const width = Math.max(1, Math.round(columns * cellWidth));
  const height = isMixed
    ? Math.round((standardRows * 2 + squareRows) * smallCellHeight)
    : Math.round(rows * smallCellHeight);
  const pixelRatio = window.devicePixelRatio || 1;
  const mixedRowDefinitions = [];
  if (isMixed && currentCalculation.squarePosition === "top" && squareRows > 0) {
    mixedRowDefinitions.push({ kind: "square" });
  }
  for (let index = 0; index < standardRows; index += 1) mixedRowDefinitions.push({ kind: "standard" });
  if (isMixed && currentCalculation.squarePosition === "bottom" && squareRows > 0) {
    mixedRowDefinitions.push({ kind: "square" });
  }

  checkerboard.width = Math.round(width * pixelRatio);
  checkerboard.height = Math.round(height * pixelRatio);
  checkerboard.style.width = `${width}px`;
  checkerboardContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  checkerboardContext.clearRect(0, 0, width, height);

  if (isMixed) {
    let y = 0;
    mixedRowDefinitions.forEach((definition, rowIndex) => {
      const panelHeight = definition.kind === "square" ? smallCellHeight : smallCellHeight * 2;
      for (let column = 0; column < columns; column += 1) {
        const colorIndex = rowIndex + column;
        checkerboardContext.fillStyle = definition.kind === "square"
          ? (colorIndex % 2 === 0 ? "#f0d99a" : "#c9a84d")
          : (colorIndex % 2 === 0 ? "#e5eaff" : "#526fe7");
        checkerboardContext.fillRect(column * cellWidth, y, Math.ceil(cellWidth), Math.ceil(panelHeight));
        checkerboardContext.strokeStyle = "#40548f";
        checkerboardContext.lineWidth = 1.5;
        checkerboardContext.strokeRect(
          column * cellWidth + 0.5,
          y + 0.5,
          Math.max(1, cellWidth - 1),
          Math.max(1, panelHeight - 1),
        );
      }
      y += panelHeight;
    });
  } else {
    const cellHeight = smallCellHeight;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        checkerboardContext.fillStyle = (row + column) % 2 === 0 ? "#e5eaff" : "#526fe7";
        checkerboardContext.fillRect(column * cellWidth, row * cellHeight, Math.ceil(cellWidth), Math.ceil(cellHeight));
      }
    }
    const allocation = currentCalculation ? calculateCurrentPortAllocation() : null;
    if (allocation?.valid) {
      allocation.tiles.forEach((tile) => {
        const x = tile.column * cellWidth;
        const y = tile.row * cellHeight;
        const tileWidth = tile.columns * cellWidth;
        const tileHeight = tile.rows * cellHeight;
        checkerboardContext.fillStyle = `${tile.color}99`;
        checkerboardContext.fillRect(x, y, tileWidth, tileHeight);
      });
    }
    checkerboardContext.strokeStyle = "rgba(255, 255, 255, 0.82)";
    for (let column = 0; column <= columns; column += 1) {
      const x = Math.round(column * cellWidth) + 0.5;
      checkerboardContext.beginPath();
      checkerboardContext.moveTo(x, 0);
      checkerboardContext.lineTo(x, height);
      checkerboardContext.stroke();
    }
    for (let row = 0; row <= rows; row += 1) {
      const y = Math.round(row * cellHeight) + 0.5;
      checkerboardContext.beginPath();
      checkerboardContext.moveTo(0, y);
      checkerboardContext.lineTo(width, y);
      checkerboardContext.stroke();
    }
  }
  drawCheckerboardPanelNumbers({
    columns,
    rows,
    cellWidth,
    smallCellHeight,
    isMixed,
    mixedRowDefinitions,
  });
  drawCheckerboardWiring({
    columns,
    rows,
    cellWidth,
    smallCellHeight,
    isMixed,
    mixedRowDefinitions,
  });

  const printCanvas = document.querySelector("#print-checkerboard");
  printCanvas.width = checkerboard.width;
  printCanvas.height = checkerboard.height;
  printCanvas.style.width = checkerboard.style.width;
  printCanvas.getContext("2d").drawImage(checkerboard, 0, 0);
  applyCheckerboardView();
}

function drawCheckerboardPanelNumbers({
  columns,
  rows,
  cellWidth,
  smallCellHeight,
  isMixed,
  mixedRowDefinitions,
}) {
  if (!currentCalculation || currentCalculation.panelCount > 2000) return;
  const [vertical, horizontal] = (document.querySelector("#signal-start")?.value || "top-left").split("-");
  const startRight = horizontal === "right";
  const startBottom = vertical === "bottom";
  const zigzag = document.querySelector("#signal-routing")?.value === "zigzag";
  const rowPositions = [];
  let offsetY = 0;
  if (isMixed) {
    mixedRowDefinitions.forEach(({ kind }) => {
      const panelHeight = kind === "square" ? smallCellHeight : smallCellHeight * 2;
      rowPositions.push({ centerY: offsetY + panelHeight / 2, panelHeight });
      offsetY += panelHeight;
    });
  } else {
    for (let row = 0; row < rows; row += 1) {
      rowPositions.push({ centerY: (row + 0.5) * smallCellHeight, panelHeight: smallCellHeight });
    }
  }
  let number = 1;
  for (let sequenceRow = 0; sequenceRow < rows; sequenceRow += 1) {
    const row = startBottom ? rows - sequenceRow - 1 : sequenceRow;
    const rightToLeft = startRight !== (zigzag && sequenceRow % 2 === 1);
    for (let step = 0; step < columns; step += 1) {
      const column = rightToLeft ? columns - step - 1 : step;
      checkerboardContext.fillStyle = "#182033";
      checkerboardContext.font = `600 ${Math.max(8, Math.min(12, rowPositions[row].panelHeight * 0.22))}px sans-serif`;
      checkerboardContext.textAlign = "center";
      checkerboardContext.textBaseline = "middle";
      checkerboardContext.fillText(
        String(number),
        (column + 0.5) * cellWidth,
        rowPositions[row].centerY,
      );
      number += 1;
    }
  }
}

function drawCheckerboardWiring({
  columns,
  rows,
  cellWidth,
  smallCellHeight,
  isMixed,
  mixedRowDefinitions,
}) {
  if (!currentCalculation) return;
  const showData = document.querySelector("#show-data-routing").checked;
  const showPower = document.querySelector("#show-power-routing").checked;
  if (!showData && !showPower) return;

  const connections = window.PanelDiagram.buildConnections({
    columns,
    rows,
    method: document.querySelector("#wiring-method").value,
    startPosition: document.querySelector("#signal-start").value,
    routing: document.querySelector("#signal-routing").value,
  });
  if (!connections || connections.tooLarge) return;

  const feedValue = document.querySelector("#power-infeed-count").value;
  const feedCount = feedValue === "" ? 0 : Number(feedValue);
  const powerRoutes = window.PanelDiagram.buildPowerRoutes(
    connections.powerPaths,
    feedCount,
    currentCalculation.panelCount,
  );
  const panelGeometry = new Map();
  let y = 0;
  for (let row = 0; row < rows; row += 1) {
    const panelHeight = isMixed
      ? (mixedRowDefinitions[row]?.kind === "square" ? smallCellHeight : smallCellHeight * 2)
      : smallCellHeight;
    for (let column = 0; column < columns; column += 1) {
      panelGeometry.set(`${column},${row}`, {
        centerX: (column + 0.5) * cellWidth,
        centerY: y + panelHeight / 2,
        halfWidth: cellWidth / 2,
        halfHeight: panelHeight / 2,
      });
    }
    y += panelHeight;
  }

  const context = checkerboardContext;
  const drawEdge = (edge, kind) => {
    const from = panelGeometry.get(`${edge.from.column},${edge.from.row}`);
    const to = panelGeometry.get(`${edge.to.column},${edge.to.row}`);
    if (!from || !to) return;
    const horizontal = edge.from.row === edge.to.row;
    const directionX = Math.sign(to.centerX - from.centerX);
    const directionY = Math.sign(to.centerY - from.centerY);
    const offset = kind === "data" ? 2 : -2;
    const x1 = from.centerX + (horizontal ? directionX * from.halfWidth : offset);
    const y1 = from.centerY + (horizontal ? offset : directionY * from.halfHeight);
    const x2 = to.centerX - (horizontal ? directionX * to.halfWidth : offset);
    const y2 = to.centerY - (horizontal ? offset : directionY * to.halfHeight);
    const color = kind === "data" ? "#174db5" : "#b85008";

    context.save();
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = Math.max(1.5, Math.min(3, cellWidth * 0.07));
    context.lineCap = "round";
    context.shadowColor = "rgba(255,255,255,0.9)";
    context.shadowBlur = 2;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const arrowLength = Math.max(4, Math.min(8, cellWidth * 0.18));
    context.beginPath();
    context.moveTo(x2, y2);
    context.lineTo(
      x2 - arrowLength * Math.cos(angle - Math.PI / 6),
      y2 - arrowLength * Math.sin(angle - Math.PI / 6),
    );
    context.lineTo(
      x2 - arrowLength * Math.cos(angle + Math.PI / 6),
      y2 - arrowLength * Math.sin(angle + Math.PI / 6),
    );
    context.closePath();
    context.fill();
    context.restore();
  };

  if (showData) connections.edges.forEach((edge) => drawEdge(edge, "data"));
  if (showPower && powerRoutes.valid) powerRoutes.edges.forEach((edge) => drawEdge(edge, "power"));

  if (!showPower || !powerRoutes.valid || !powerRoutes.feedStarts.length) return;
  powerRoutes.segments.forEach((segment) => {
    if (!segment.length) return;
    const panel = segment[0];
    const basePath = connections.powerPaths.find((path) => path.some(
      (item) => item.column === panel.column && item.row === panel.row,
    ));
    const baseIndex = basePath?.findIndex(
      (item) => item.column === panel.column && item.row === panel.row,
    ) ?? -1;
    const next = segment[1] || basePath?.[baseIndex + 1];
    const previous = basePath?.[baseIndex - 1];
    const directionX = next
      ? Math.sign(next.column - panel.column)
      : previous ? Math.sign(panel.column - previous.column) : 0;
    const directionY = next
      ? Math.sign(next.row - panel.row)
      : previous ? Math.sign(panel.row - previous.row) : -1;
    const geometry = panelGeometry.get(`${panel.column},${panel.row}`);
    if (!geometry) return;
    const boundaryX = geometry.centerX - directionX * geometry.halfWidth;
    const boundaryY = geometry.centerY - directionY * geometry.halfHeight;
    const markerX = boundaryX - directionX * 9;
    const markerY = boundaryY - directionY * 9;
    context.save();
    context.strokeStyle = "#b85008";
    context.fillStyle = "#fff2e4";
    context.lineWidth = Math.max(1.5, Math.min(3, cellWidth * 0.07));
    context.shadowColor = "rgba(255,255,255,0.9)";
    context.shadowBlur = 2;
    context.beginPath();
    context.moveTo(markerX + directionX * 3, markerY + directionY * 3);
    context.lineTo(boundaryX, boundaryY);
    context.stroke();
    context.beginPath();
    context.arc(markerX, markerY, Math.max(2.5, Math.min(4, cellWidth * 0.1)), 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.restore();
  });
}

function renderConnectionDiagrams() {
  const options = {
    columns: currentCalculation?.columns,
    rows: currentCalculation?.rows,
    method: document.querySelector("#wiring-method").value,
    startPosition: document.querySelector("#signal-start").value,
    routing: document.querySelector("#signal-routing").value,
  };
  const feedCountValue = document.querySelector("#power-infeed-count").value;
  const feedCount = feedCountValue === "" ? 0 : Number(feedCountValue);
  const showData = document.querySelector("#show-data-routing").checked;
  const showPower = document.querySelector("#show-power-routing").checked;
  window.PanelDiagram.render(
    document.querySelector("#combined-connection-diagram"),
    { ...options, feedCount, showData, showPower },
  );
  window.PanelDiagram.render(
    document.querySelector("#print-combined-connection-diagram"),
    { ...options, feedCount, showData, showPower },
  );
}

function clearInvalidResults() {
  [
    "#panel-count",
    "#box-count",
    "#panel-layout",
    "#coverage-size",
    "#screen-resolution",
    "#pixel-count",
    "#jumper-count",
    "#board-dimensions",
    "#print-wall-size",
    "#print-coverage-size",
    "#print-cabinet-layout",
    "#print-cabinet-count",
    "#print-resolution",
    "#print-pixel-count",
    "#print-box-count",
  ].forEach((selector) => {
    document.querySelector(selector).textContent = "—";
  });
  checkerboard.width = 0;
  checkerboard.height = 0;
  checkerboard.style.width = "0";
  document.querySelector("#print-checkerboard").width = 0;
  document.querySelector("#print-checkerboard").height = 0;
  currentCalculation = null;
  renderConnectionDiagrams();
  renderAdvancedCalculations();
  renderPackingList();
}

const technicalSettingInputs = {
  powerMaxWatts: "#power-max-watts",
  powerAverageWatts: "#power-average-watts",
  powerVoltage: "#power-voltage",
  powerPhase: "#power-phase",
  powerFactor: "#power-factor",
  powerCircuitAmps: "#power-circuit-amps",
  powerReservePercent: "#power-reserve-percent",
  wiringMethod: "#wiring-method",
  wiringCustomCount: "#wiring-custom-count",
  controllerLeadCount: "#controller-lead-count",
  powerInfeedCount: "#power-infeed-count",
  dataSparePercent: "#data-spare-percent",
  powerSparePercent: "#power-spare-percent",
  signalStart: "#signal-start",
  signalRouting: "#signal-routing",
  mixedSquarePosition: "#mixed-square-position",
};

function getTechnicalSettings() {
  const settings = {};
  Object.entries(technicalSettingInputs).forEach(([key, selector]) => {
    const input = document.querySelector(selector);
    if (input.type === "number") {
      if (input.value !== "") settings[key] = Number(input.value);
    } else {
      settings[key] = input.value;
    }
  });
  settings.controllerModelId = selectedControllerModelId || null;
  return settings;
}

function applyTechnicalSettings(settings) {
  resetTechnicalSettings();
  const safeSettings = settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {};
  Object.entries(technicalSettingInputs).forEach(([key, selector]) => {
    const input = document.querySelector(selector);
    const value = safeSettings[key];
    if (input.type === "number") {
      input.value = typeof value === "number" && Number.isFinite(value) ? String(value) : "";
    } else if (typeof value === "string" && [...input.options].some((option) => option.value === value)) {
      input.value = value;
    }
  });
  selectedControllerModelId = typeof safeSettings.controllerModelId === "string"
    ? safeSettings.controllerModelId
    : "";
  document.querySelector("#controller-model-select").value = selectedControllerModelId;
  renderAdvancedCalculations();
}

function resetTechnicalSettings() {
  Object.values(technicalSettingInputs).forEach((selector) => {
    const input = document.querySelector(selector);
    if (input.type === "number") input.value = "";
    else input.selectedIndex = 0;
  });
  document.querySelector("#wiring-custom-count").value = "0";
  document.querySelector("#controller-lead-count").value = "";
  document.querySelector("#power-infeed-count").value = "";
  document.querySelector("#data-spare-percent").value = "0";
  document.querySelector("#power-spare-percent").value = "0";
  selectedControllerModelId = "";
  document.querySelector("#controller-model-select").value = "";
  renderAdvancedCalculations();
}

function calculateCurrentPortAllocation() {
  if (!currentCalculation) return null;
  if (currentCalculation.panelType === "mixed") return null;
  const model = controllerModels.find((item) => item.id === selectedControllerModelId);
  if (!model) return null;
  const panelPixelHeight = currentCalculation.panelType === "standard" ? 256 : 128;
  return window.AdvancedCalculators.calculatePortAllocation({
    columns: currentCalculation.columns,
    rows: currentCalculation.rows,
    panelPixelWidth: 128,
    panelPixelHeight,
    model,
    startPosition: document.querySelector("#signal-start").value,
    routing: document.querySelector("#signal-routing").value,
  });
}

function renderAdvancedCalculations() {
  const powerResults = document.querySelector("#power-results");
  const phase = document.querySelector("#power-phase").value;
  document.querySelector("#power-factor-field").hidden = phase !== "three";
  const powerInput = {
    panelCount: currentCalculation?.panelCount,
    maxWattsPerPanel: Number(document.querySelector("#power-max-watts").value),
    averageWattsPerPanel: Number(document.querySelector("#power-average-watts").value),
    voltage: Number(document.querySelector("#power-voltage").value),
    phase,
    powerFactor: Number(document.querySelector("#power-factor").value),
    circuitAmps: Number(document.querySelector("#power-circuit-amps").value),
    reservePercent: Number(document.querySelector("#power-reserve-percent").value),
  };
  const powerFields = [
    "#power-max-watts",
    "#power-average-watts",
    "#power-voltage",
    "#power-circuit-amps",
    "#power-reserve-percent",
  ];
  if (phase === "three") powerFields.push("#power-factor");
  const hasPowerInput = powerFields
    .every((selector) => document.querySelector(selector).value !== "");
  const power = currentCalculation && hasPowerInput
    ? window.AdvancedCalculators.calculatePower(powerInput)
    : null;
  powerResults.textContent = power
    ? `최대 ${formatNumber(Math.round(power.maxWatts))}W · 평균 ${formatNumber(Math.round(power.averageWatts))}W\n최대 전류 ${power.maxCurrent.toFixed(1)}A · 평균 전류 ${power.averageCurrent.toFixed(1)}A\n회로 ${formatNumber(power.circuitCount)}개 · 회로당 최대 약 ${power.estimatedAmpsPerCircuit.toFixed(1)}A (여유율 반영 한도 ${power.availableAmpsPerCircuit.toFixed(1)}A)`
    : currentCalculation && hasPowerInput
      ? "입력 사양을 확인해 주세요. 평균 전력은 최대 전력을 초과할 수 없습니다."
      : "패널 전력, 전압, 회로 사양, 여유율을 입력해 주세요.";

  const allocation = calculateCurrentPortAllocation();
  const controllerResults = document.querySelector("#controller-results");
  const printControllerSummary = document.querySelector("#print-controller-summary");
  const portList = document.querySelector("#controller-port-list");
  portList.replaceChildren();
  if (!selectedControllerModelId) {
    controllerResults.textContent = controllerModels.length
      ? "컨트롤러 모델을 선택하면 포트별 패널 배치를 계산합니다."
      : "등록된 컨트롤러 모델이 없습니다.";
  } else if (!allocation) {
    controllerResults.textContent = "선택한 컨트롤러 모델을 찾을 수 없습니다.";
  } else {
    controllerResults.textContent = allocation.valid
      ? `전체 ${formatNumber(allocation.totalPixels)}px · 사용 포트 ${formatNumber(allocation.usedPorts)}개 · 예비 포트 ${formatNumber(allocation.sparePorts)}개`
      : allocation.reason;
    (allocation.tiles || []).forEach((tile) => {
      const item = document.createElement("p");
      item.className = "controller-port-item";
      item.style.setProperty("--port-color", tile.color);
      item.textContent = `포트 ${tile.port}: ${tile.columns}열 × ${tile.rows}행 · ${formatNumber(tile.pixels)}px`;
      portList.append(item);
    });
  }
  printControllerSummary.textContent = allocation?.valid
    ? `${controllerModels.find((model) => model.id === selectedControllerModelId)?.manufacturer || ""} ${controllerModels.find((model) => model.id === selectedControllerModelId)?.model_name || ""} · 사용 ${allocation.usedPorts}포트 / 예비 ${allocation.sparePorts}포트 · 번호는 신호 연결 순서`
    : `${document.querySelector("#signal-routing").value === "zigzag" ? "지그재그" : "순차"} 신호 연결 · 번호는 신호 연결 순서`;
  renderConnectionDiagrams();

  const wiringResults = document.querySelector("#wiring-results");
  if (!currentCalculation) {
    wiringResults.textContent = "LED 월 크기를 입력하면 케이블 수량을 계산합니다.";
    return;
  }
  const wiringCounts = getWiringCounts();
  const leadCount = Number(document.querySelector("#controller-lead-count").value);
  const infeedInput = document.querySelector("#power-infeed-count");
  const infeedCount = infeedInput.value === "" ? 0 : Number(infeedInput.value);
  const powerRoutes = getPowerRoutes(infeedCount);
  const invalidPowerRoutes = Boolean(powerRoutes && !powerRoutes.valid);
  infeedInput.setCustomValidity(invalidPowerRoutes ? powerRoutes.reason : "");
  const validCounts = [leadCount, infeedCount].every((count) => Number.isInteger(count) && count >= 0)
    && Boolean(powerRoutes?.valid);
  wiringResults.textContent = wiringCounts && validCounts
    ? `이더콘 점퍼 ${formatNumber(wiringCounts.data.totalCount)}개 (${formatNumber(wiringCounts.data.baseCount)} + 예비 ${formatNumber(wiringCounts.data.spareCount)}) · 파워콘 점퍼 ${formatNumber(wiringCounts.power.totalCount)}개 (${formatNumber(wiringCounts.power.baseCount)} + 예비 ${formatNumber(wiringCounts.power.spareCount)})\n컨트롤러 연결 장선 ${formatNumber(leadCount)}개 · 전원 인입선 ${formatNumber(infeedCount)}개`
    : invalidPowerRoutes
      ? powerRoutes.reason
      : "배선 수량과 예비율은 0 이상의 정수, 예비율은 0~100%로 입력해 주세요.";
}

function getPowerRoutes(feedCount) {
  if (!currentCalculation) return null;
  const connections = window.PanelDiagram.buildConnections({
    columns: currentCalculation.columns,
    rows: currentCalculation.rows,
    method: document.querySelector("#wiring-method").value,
    startPosition: document.querySelector("#signal-start").value,
    routing: document.querySelector("#signal-routing").value,
  });
  if (!connections || connections.tooLarge) return null;
  return window.PanelDiagram.buildPowerRoutes(
    connections.powerPaths,
    feedCount,
    currentCalculation.panelCount,
  );
}

function getWiringCounts() {
  if (!currentCalculation) return null;
  const infeedValue = document.querySelector("#power-infeed-count").value;
  const powerRoutes = getPowerRoutes(infeedValue === "" ? 0 : Number(infeedValue));
  if (!powerRoutes?.valid) return null;
  const input = {
    columns: currentCalculation.columns,
    rows: currentCalculation.rows,
    method: document.querySelector("#wiring-method").value,
    customCount: Number(document.querySelector("#wiring-custom-count").value),
  };
  const data = window.AdvancedCalculators.calculateWiring({
    ...input,
    sparePercent: Number(document.querySelector("#data-spare-percent").value),
  });
  const powerInput = powerRoutes.unknown
    ? input
    : { ...input, method: "custom", customCount: powerRoutes.edges.length };
  const power = window.AdvancedCalculators.calculateWiring({
    ...powerInput,
    sparePercent: Number(document.querySelector("#power-spare-percent").value),
  });
  return data && power ? { data, power } : null;
}

function renderControllerModels() {
  const select = document.querySelector("#controller-model-select");
  const selectedId = selectedControllerModelId;
  select.replaceChildren(makeOption(
    controllerModels.length ? "컨트롤러 모델을 선택하세요" : "등록된 모델이 없습니다",
    "",
  ));
  controllerModels.forEach((model) => {
    select.append(makeOption(`${model.manufacturer} ${model.model_name} · ${model.port_count}포트`, model.id));
  });
  selectedControllerModelId = controllerModels.some((model) => model.id === selectedId) ? selectedId : "";
  select.value = selectedControllerModelId;

  const list = document.querySelector("#controller-model-list");
  list.replaceChildren();
  controllerModels.forEach((model) => {
    const row = document.createElement("div");
    row.className = "controller-model-row";
    const details = document.createElement("span");
    details.textContent = `${model.manufacturer} ${model.model_name} · ${model.port_count}포트 · 포트당 ${formatNumber(model.port_max_pixels)}px${model.notes ? ` · ${model.notes}` : ""}`;
    row.append(details);
    if (isAdmin()) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button button-danger";
      remove.textContent = "삭제";
      remove.addEventListener("click", () => deleteControllerModel(model));
      row.append(remove);
    }
    list.append(row);
  });
  renderAdvancedCalculations();
  if (currentCalculation) {
    updateCheckerboard(
      currentCalculation.columns,
      currentCalculation.rows,
      currentCalculation.panelType === "standard" ? 0.5 : 1,
    );
  }
}

async function loadControllerModels() {
  const records = await controllerApi.list();
  if (!Array.isArray(records)) throw new Error("컨트롤러 사양 목록 형식이 올바르지 않습니다.");
  controllerModels = records;
  renderControllerModels();
  return true;
}

async function saveControllerModel(event) {
  event.preventDefault();
  if (!isAdmin()) return;
  const form = document.querySelector("#controller-model-form");
  if (!form.reportValidity()) return;
  const model = {
    manufacturer: document.querySelector("#controller-manufacturer").value.trim(),
    model_name: document.querySelector("#controller-model-name").value.trim(),
    port_count: Number(document.querySelector("#controller-port-count").value),
    port_max_pixels: Number(document.querySelector("#controller-port-pixels").value),
    port_max_width: Number(document.querySelector("#controller-port-width").value),
    port_max_height: Number(document.querySelector("#controller-port-height").value),
    total_pixels: Number(document.querySelector("#controller-total-pixels").value),
    notes: document.querySelector("#controller-notes").value.trim() || null,
  };
  try {
    await controllerApi.save(model);
    form.reset();
    await loadControllerModels();
    setDbStatus("컨트롤러 사양을 저장했습니다", "success");
  } catch (error) {
    setDbStatus("컨트롤러 사양을 저장하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  }
}

async function deleteControllerModel(model) {
  if (!isAdmin() || !window.confirm(`“${model.manufacturer} ${model.model_name}” 사양을 삭제할까요?`)) return;
  try {
    await controllerApi.remove(model.id);
    if (selectedControllerModelId === model.id) selectedControllerModelId = "";
    await loadControllerModels();
    setDbStatus("컨트롤러 사양을 삭제했습니다", "success");
  } catch (error) {
    setDbStatus("컨트롤러 사양을 삭제하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  }
}

function renderInventory() {
  const selector = document.querySelector("#inventory-item-select");
  const selectedId = selector.value;
  selector.replaceChildren(makeOption(
    inventoryItems.length ? "장비를 선택하세요" : "재고 항목이 없습니다",
    "",
  ));
  inventoryItems.forEach((item) => {
    selector.append(makeOption(
      `${item.name} · 사용 가능 ${formatNumber(Number(item.available_quantity))} / ${formatNumber(Number(item.quantity))} ${item.unit}`,
      item.id,
    ));
  });
  if (inventoryItems.some((item) => item.id === selectedId)) selector.value = selectedId;
  selector.disabled = inventoryItems.length === 0;
  document.querySelector("#inventory-item-form").hidden = !isAdmin();
  renderInventoryStockList();
  renderInventoryComparison();
  renderProjectEquipment();
}

function renderInventoryStockList() {
  const list = document.querySelector("#inventory-stock-list");
  list.replaceChildren();
  if (inventoryItems.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = accessToken ? "등록된 창고 재고가 없습니다." : "로그인하면 창고 재고를 확인할 수 있습니다.";
    list.append(empty);
    return;
  }
  inventoryItems.forEach((item) => {
    const row = document.createElement("div");
    row.className = "inventory-stock-row";
    const description = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = item.name;
    const detail = document.createElement("span");
    detail.textContent = [
      item.model,
      item.specification,
      `${formatNumber(Number(item.quantity))} ${item.unit}`,
      item.location,
      item.notes,
    ].filter(Boolean).join(" · ");
    description.append(name, detail);
    row.append(description);
    if (isAdmin()) {
      const actions = document.createElement("div");
      actions.className = "catalog-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "button button-secondary";
      edit.textContent = "수정";
      edit.addEventListener("click", () => {
        document.querySelector("#inventory-name").value = item.name;
        document.querySelector("#inventory-model").value = item.model || "";
        document.querySelector("#inventory-specification").value = item.specification || "";
        document.querySelector("#inventory-stock-quantity").value = item.quantity;
        document.querySelector("#inventory-unit").value = item.unit;
        document.querySelector("#inventory-location").value = item.location || "";
        document.querySelector("#inventory-notes").value = item.notes || "";
        document.querySelector("#inventory-item-form").dataset.editingId = item.id;
        document.querySelector("#inventory-item-form button[type=submit]").textContent = "수정 내용 저장";
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "button button-danger";
      remove.textContent = "삭제";
      remove.addEventListener("click", () => deleteInventoryItem(item));
      actions.append(edit, remove);
      row.append(actions);
    }
    list.append(row);
  });
}

function getPreparedMaterialRequirements() {
  const requirements = [];
  if (currentCalculation) {
    const wiringCounts = getWiringCounts();
    if (currentCalculation.panelType === "mixed") {
      requirements.push(
        { name: "LED 세로형 패널 (500 × 1000mm)", quantity: currentCalculation.standardPanelCount, unit: "장" },
        { name: "LED 정사각형 패널 (500 × 500mm)", quantity: currentCalculation.squarePanelCount, unit: "장" },
      );
    } else {
      requirements.push({ name: "LED 패널", quantity: currentCalculation.panelCount, unit: "장" });
    }
    requirements.push(
      {
        name: "이더콘 케이블 (단선)",
        quantity: wiringCounts?.data.totalCount ?? currentCalculation.jumperCount,
        unit: "개",
      },
      {
        name: "파워콘 케이블 (단선)",
        quantity: wiringCounts?.power.totalCount ?? currentCalculation.jumperCount,
        unit: "개",
      },
    );
    const leadCount = Number(document.querySelector("#controller-lead-count").value);
    const infeedCount = Number(document.querySelector("#power-infeed-count").value);
    if (Number.isInteger(leadCount) && leadCount > 0) {
      requirements.push({ name: "컨트롤러 연결 장선", quantity: leadCount, unit: "개" });
    }
    if (Number.isInteger(infeedCount) && infeedCount > 0) {
      requirements.push({ name: "전원 인입선", quantity: infeedCount, unit: "개" });
    }
  }
  selectedMaterials.forEach(({ material, quantity }) => {
    requirements.push({
      name: material.name,
      quantity,
      unit: material.unit,
      notes: material.notes || "",
    });
  });
  return requirements;
}

function renderInventoryComparison() {
  const summary = document.querySelector("#inventory-summary");
  summary.replaceChildren();
  const matched = getPreparedMaterialRequirements().map((requirement) => {
    const item = inventoryItems.find((stock) => (
      stock.name.trim().toLocaleLowerCase("ko") === requirement.name.trim().toLocaleLowerCase("ko")
      && stock.unit.trim().toLocaleLowerCase("ko") === requirement.unit.trim().toLocaleLowerCase("ko")
    ));
    return item ? { requirement, item } : null;
  }).filter(Boolean);
  const heading = document.createElement("h3");
  heading.textContent = "준비서 필요량과 재고 비교";
  summary.append(heading);
  if (matched.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-note";
    message.textContent = "준비서 자재명·단위와 일치하는 재고 항목이 있으면 부족 수량을 표시합니다.";
    summary.append(message);
    return;
  }
  const table = document.createElement("table");
  table.className = "inventory-comparison-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  ["자재", "필요", "현재 보유", "부족"].forEach((text) => {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = text;
    headerRow.append(cell);
  });
  head.append(headerRow);
  const body = document.createElement("tbody");
  matched.forEach(({ requirement, item }) => {
    const availableQuantity = window.Inventory.availableForProject(
      Number(item.available_quantity ?? item.quantity),
      projectEquipment,
      item.id,
    );
    const shortage = window.Inventory.shortage(requirement.quantity, availableQuantity);
    const row = document.createElement("tr");
    if (shortage > 0) row.className = "inventory-shortage";
    [requirement.name, `${formatNumber(requirement.quantity)} ${requirement.unit}`, `${formatNumber(availableQuantity)} ${item.unit}`, `${formatNumber(shortage)} ${item.unit}`]
      .forEach((text) => {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      });
    body.append(row);
  });
  table.append(head, body);
  summary.append(table);
}

function renderProjectEquipment() {
  const list = document.querySelector("#project-equipment-list");
  list.replaceChildren();
  if (!activeProjectId) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = "장비를 예약하거나 반출하려면 프로젝트를 먼저 저장하세요.";
    list.append(empty);
    return;
  }
  if (projectEquipment.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = "이 프로젝트에 예약된 장비가 없습니다.";
    list.append(empty);
    return;
  }
  projectEquipment.forEach((entry) => {
    const row = document.createElement("article");
    row.className = "project-equipment-row";
    const name = document.createElement("strong");
    name.textContent = entry.inventory_items?.name || "재고 항목 삭제됨";
    const state = document.createElement("p");
    state.textContent = `예약 ${formatNumber(Number(entry.reserved_quantity))} · 반출 ${formatNumber(Number(entry.checked_out_quantity))} · 반납 ${formatNumber(Number(entry.returned_quantity))} · 파손 ${formatNumber(Number(entry.damaged_quantity))} · 분실 ${formatNumber(Number(entry.lost_quantity))}`;
    const due = document.createElement("span");
    due.textContent = [
      entry.checkout_by ? `담당 ${entry.checkout_by}` : "",
      entry.due_at ? `반납 예정 ${entry.due_at}` : "",
      entry.notes,
    ].filter(Boolean).join(" · ");
    row.append(name, state);
    if (due.textContent) row.append(due);
    list.append(row);
  });
}

async function loadInventoryItems() {
  const records = await inventoryApi.listItems();
  if (!Array.isArray(records)) throw new Error("재고 목록 형식이 올바르지 않습니다.");
  inventoryItems = records;
  renderInventory();
  return true;
}

async function loadProjectEquipment() {
  if (!activeProjectId) {
    equipmentRequestSequence += 1;
    projectEquipment = [];
    renderProjectEquipment();
    return true;
  }
  const requestSequence = ++equipmentRequestSequence;
  const requestedProjectId = activeProjectId;
  let records;
  try {
    records = await inventoryApi.listProjectEquipment(requestedProjectId);
  } catch (error) {
    if (requestSequence !== equipmentRequestSequence || requestedProjectId !== activeProjectId) return true;
    throw error;
  }
  if (!Array.isArray(records)) throw new Error("프로젝트 장비 목록 형식이 올바르지 않습니다.");
  if (requestSequence !== equipmentRequestSequence || requestedProjectId !== activeProjectId) return true;
  projectEquipment = records;
  renderProjectEquipment();
  renderInventoryComparison();
  return true;
}

async function saveInventoryItem(event) {
  event.preventDefault();
  if (!isAdmin()) return;
  const form = document.querySelector("#inventory-item-form");
  if (!form.reportValidity()) return;
  const item = {
    name: document.querySelector("#inventory-name").value.trim(),
    model: document.querySelector("#inventory-model").value.trim() || null,
    specification: document.querySelector("#inventory-specification").value.trim() || null,
    quantity: Number(document.querySelector("#inventory-stock-quantity").value),
    unit: document.querySelector("#inventory-unit").value.trim(),
    location: document.querySelector("#inventory-location").value.trim() || null,
    notes: document.querySelector("#inventory-notes").value.trim() || null,
  };
  const editingId = form.dataset.editingId;
  try {
    const records = await inventoryApi.saveItem(item, editingId || null);
    if (!Array.isArray(records) || records.length !== 1) throw new Error("저장한 재고 항목을 확인할 수 없습니다.");
    form.reset();
    delete form.dataset.editingId;
    form.querySelector("button[type=submit]").textContent = "재고 저장";
    await loadInventoryItems();
    setDbStatus(editingId ? "재고 정보를 수정했습니다" : "재고 항목을 저장했습니다", "success");
  } catch (error) {
    setDbStatus("재고를 저장하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  }
}

async function deleteInventoryItem(item) {
  if (!isAdmin() || !window.confirm(`“${item.name}” 재고 항목을 삭제할까요?`)) return;
  try {
    await inventoryApi.removeItem(item.id);
    await loadInventoryItems();
    setDbStatus("재고 항목을 삭제했습니다", "success");
  } catch (error) {
    setDbStatus("재고 항목을 삭제하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  }
}

async function recordEquipmentMovement(action) {
  if (!activeProjectId) {
    setProjectStatus("장비 관리를 사용하려면 프로젝트를 먼저 저장하세요", "error");
    return;
  }
  const inventoryItemId = document.querySelector("#inventory-item-select").value;
  const quantityInput = document.querySelector("#inventory-movement-quantity");
  const quantity = Number(quantityInput.value);
  if (!inventoryItemId || !quantityInput.checkValidity() || !Number.isFinite(quantity) || quantity <= 0) {
    quantityInput.reportValidity();
    setProjectStatus("재고 장비와 0보다 큰 수량을 입력해 주세요", "error");
    return;
  }
  try {
    await inventoryApi.recordMovement({
      projectId: activeProjectId,
      inventoryItemId,
      action,
      quantity,
      checkoutBy: document.querySelector("#inventory-checkout-by").value.trim() || null,
      dueAt: document.querySelector("#inventory-due-date").value || null,
    });
    await Promise.all([loadInventoryItems(), loadProjectEquipment()]);
    setProjectStatus("장비 상태를 기록했습니다", "success");
  } catch (error) {
    setProjectStatus("장비 상태를 기록하지 못했습니다", "error");
    setDbStatus(error.message, "error");
  }
}

function exportProjectCsv() {
  if (!currentCalculation) {
    widthInput.reportValidity();
    heightInput.reportValidity();
    return;
  }
  const rows = [
    ["구분", "항목", "수량", "단위", "비고"],
    ["프로젝트", "프로젝트명", document.querySelector("#project-name").value.trim(), "", ""],
    ["프로젝트", "장소", document.querySelector("#venue").value.trim(), "", ""],
    ["프로젝트", "행사 날짜", document.querySelector("#event-date").value, "", ""],
    ["프로젝트", "담당자", document.querySelector("#contact-name").value.trim(), "", ""],
    ["LED 계산", "벽 크기", `${currentCalculation.wallWidth} × ${currentCalculation.wallHeight}`, "m", ""],
    ["LED 계산", "패널 규격", currentCalculation.panelSize, "", ""],
    ["LED 계산", "패널 수", currentCalculation.panelCount, "장", ""],
    ...(currentCalculation.panelType === "mixed" ? [
      ["LED 계산", "세로형 패널 수", currentCalculation.standardPanelCount, "장", ""],
      ["LED 계산", "정사각형 패널 수", currentCalculation.squarePanelCount, "장", ""],
      ["LED 계산", "세로형 박스 수", currentCalculation.standardBoxCount, "박스", ""],
      ["LED 계산", "정사각형 박스 수", currentCalculation.squareBoxCount, "박스", ""],
    ] : []),
    ["LED 계산", "박스 수", currentCalculation.boxCount, "박스", ""],
    ["LED 계산", "해상도", `${currentCalculation.resolutionWidth} × ${currentCalculation.resolutionHeight}`, "px", ""],
  ];
  const power = window.AdvancedCalculators.calculatePower({
    panelCount: currentCalculation.panelCount,
    maxWattsPerPanel: Number(document.querySelector("#power-max-watts").value),
    averageWattsPerPanel: Number(document.querySelector("#power-average-watts").value),
    voltage: Number(document.querySelector("#power-voltage").value),
    phase: document.querySelector("#power-phase").value,
    powerFactor: Number(document.querySelector("#power-factor").value),
    circuitAmps: Number(document.querySelector("#power-circuit-amps").value),
    reservePercent: Number(document.querySelector("#power-reserve-percent").value),
  });
  if (power) {
    rows.push(
      ["전력 계산", "최대 소비전력", power.maxWatts, "W", ""],
      ["전력 계산", "평균 소비전력", power.averageWatts, "W", ""],
      ["전력 계산", "최대 예상 전류", power.maxCurrent, "A", document.querySelector("#power-phase").value],
      ["전력 계산", "평균 예상 전류", power.averageCurrent, "A", ""],
      ["전력 계산", "필요 회로", power.circuitCount, "회로", ""],
    );
  }
  const allocation = calculateCurrentPortAllocation();
  if (allocation?.valid) {
    rows.push(
      ["컨트롤러", "사용 포트", allocation.usedPorts, "포트", ""],
      ["컨트롤러", "예비 포트", allocation.sparePorts, "포트", ""],
    );
  }
  getPreparedMaterialRequirements().forEach((requirement) => {
    rows.push(["준비 자재", requirement.name, requirement.quantity, requirement.unit, requirement.notes || ""]);
    const stock = inventoryItems.find((item) => (
      item.name.trim().toLocaleLowerCase("ko") === requirement.name.trim().toLocaleLowerCase("ko")
      && item.unit.trim().toLocaleLowerCase("ko") === requirement.unit.trim().toLocaleLowerCase("ko")
    ));
    if (stock) {
      const available = window.Inventory.availableForProject(
        Number(stock.available_quantity ?? stock.quantity),
        projectEquipment,
        stock.id,
      );
      rows.push([
        "재고 비교",
        requirement.name,
        window.Inventory.shortage(requirement.quantity, available),
        requirement.unit,
        `필요 ${requirement.quantity} / 사용 가능 ${available}`,
      ]);
    }
  });
  projectEquipment.forEach((entry) => {
    rows.push([
      "장비 반출",
      entry.inventory_items?.name || "재고 항목",
      entry.checked_out_quantity,
      entry.inventory_items?.unit || "",
      `예약 ${entry.reserved_quantity}; 반납 ${entry.returned_quantity}; 파손 ${entry.damaged_quantity}; 분실 ${entry.lost_quantity}`,
    ]);
  });
  const filename = `${(document.querySelector("#project-name").value.trim() || "ledwall-project").replace(/[\\/:*?"<>|]/g, "_")}.csv`;
  window.Printer.downloadCsv(rows, filename);
}

function openPrintPreview() {
  if (!currentCalculation) {
    widthInput.reportValidity();
    heightInput.reportValidity();
    return;
  }
  const itemCount = document.querySelectorAll("#packing-list tr").length;
  const estimatedPages = window.Printer.preparePreview(
    document.querySelector("#print-sheet"),
    document.querySelector("#print-preview-content"),
    itemCount,
  );
  document.querySelector("#print-page-estimate").textContent =
    `A4 세로 · 예상 ${estimatedPages}페이지 (항목 수에 따른 참고값)`;
  document.querySelector("#print-preview-dialog").showModal();
}

function downloadLayoutImage() {
  if (!currentCalculation) {
    widthInput.reportValidity();
    heightInput.reportValidity();
    return;
  }
  const link = document.createElement("a");
  link.href = checkerboard.toDataURL("image/png");
  link.download = `${(document.querySelector("#project-name").value.trim() || "ledwall-layout").replace(/[\\/:*?"<>|]/g, "_")}.png`;
  document.body.append(link);
  link.click();
  link.remove();
}

function updateProjectDetails() {
  const projectName = document.querySelector("#project-name").value.trim();
  const venue = document.querySelector("#venue").value.trim();
  const eventDate = document.querySelector("#event-date").value;
  const contactName = document.querySelector("#contact-name").value.trim();
  const printDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" }).format(new Date());

  document.title = `${projectName || "LED 월 설치"} - 물품준비서`;
  document.querySelector("#print-project-name").textContent = projectName || "LED 월 설치";
  document.querySelector("#print-venue").textContent = venue || "미입력";
  document.querySelector("#print-contact").textContent = contactName || "미입력";
  document.querySelector("#print-date").textContent = printDate;
  document.querySelector("#print-event-date").textContent = eventDate
    ? new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" }).format(new Date(`${eventDate}T00:00:00`))
    : "미정";
}

function updateProjectControls() {
  const isAuthenticated = accessToken !== null;
  const canUseProjects = isAuthenticated && loadedDataForUser === currentUser?.id;
  projectControls.forEach((control) => {
    control.disabled = !canUseProjects;
  });
  exportBackupButton.disabled = !isAuthenticated || loadedDataForUser !== currentUser?.id;
  exportBackupButton.hidden = !isAdmin();
  importBackupButton.hidden = !isAdmin();
  deletedProjectsButton.hidden = !isAdmin();
  adminPanel.hidden = !isAdmin();
}

function makeOption(label, value) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function renderProjectFilters() {
  projectListMode.textContent = showingDeletedProjects ? "삭제된 프로젝트" : "진행 중인 프로젝트";
}

function getFilteredMaterials() {
  const query = materialSearchInput.value.trim().toLocaleLowerCase("ko");
  const category = materialCategoryFilter.value;
  return catalogMaterials.filter((material) => {
    const searchable = [material.name, material.category, material.unit, material.notes]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("ko");
    return (!query || searchable.includes(query)) && (!category || material.category === category);
  });
}

function renderMaterialFilters() {
  const selectedCategory = materialCategoryFilter.value;
  const categories = [...new Set(catalogMaterials.map((material) => material.category).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "ko"));
  materialCategoryFilter.replaceChildren(makeOption("전체 분류", ""));
  categories.forEach((category) => materialCategoryFilter.append(makeOption(category, category)));
  if (categories.includes(selectedCategory)) materialCategoryFilter.value = selectedCategory;
}

function renderProjectList() {
  const source = showingDeletedProjects ? deletedProjects : savedProjects;
  const total = showingDeletedProjects ? deletedProjectTotal : savedProjectTotal;

  deletedProjectsButton.textContent = showingDeletedProjects
    ? "진행 중인 프로젝트 보기"
    : "삭제된 프로젝트 보기";
  projectListMode.textContent = showingDeletedProjects ? "삭제된 프로젝트" : "진행 중인 프로젝트";
  projectBrowserList.replaceChildren();
  document.querySelector("#project-results-count").textContent =
    `${formatNumber(source.length)} / ${formatNumber(total)}개 프로젝트 표시`;
  loadMoreProjectsButton.hidden = source.length >= total;
  loadMoreProjectsButton.disabled = projectLoading;
  if (source.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note project-empty";
    empty.textContent = projectLoading
      ? "프로젝트를 불러오는 중입니다."
      : projectSearchInput.value || projectDateFilter.value || projectContactFilter.value
        ? "검색 조건에 맞는 프로젝트가 없습니다."
        : "저장된 프로젝트가 없습니다.";
    projectBrowserList.append(empty);
    return;
  }

  source.forEach((project) => {
    const card = document.createElement("article");
    card.className = "project-result-card";
    const detail = document.createElement("div");
    detail.className = "project-result-detail";
    const title = document.createElement("strong");
    title.textContent = project.name;
    const metadata = document.createElement("span");
    metadata.textContent = [
      project.event_date || "날짜 미정",
      project.contact_name || "담당자 미입력",
      project.venue || "장소 미입력",
    ].join(" · ");
    const configuration = document.createElement("small");
    const panelLabel = project.panel_type === "square"
      ? "500 × 500mm"
      : project.panel_type === "mixed"
        ? "혼합 (1000mm + 500mm)"
        : "500 × 1000mm";
    configuration.textContent = `${formatMeters(Number(project.wall_width))} × ${formatMeters(Number(project.wall_height))} · ${panelLabel}`;
    detail.append(title, metadata, configuration);

    const actions = document.createElement("div");
    actions.className = "project-result-actions";
    if (showingDeletedProjects) {
      const restoreButton = document.createElement("button");
      restoreButton.className = "button button-secondary";
      restoreButton.type = "button";
      restoreButton.textContent = "복구";
      restoreButton.addEventListener("click", () => restoreProject(project));
      actions.append(restoreButton);
    } else {
      const loadButton = document.createElement("button");
      loadButton.className = "button button-primary";
      loadButton.type = "button";
      loadButton.textContent = "불러오기";
      loadButton.addEventListener("click", () => loadProject(project));
      const copyButton = document.createElement("button");
      copyButton.className = "button button-secondary";
      copyButton.type = "button";
      copyButton.textContent = "복사";
      copyButton.addEventListener("click", () => saveProject({ duplicateFrom: project }));
      actions.append(loadButton, copyButton);
      if (isAdmin()) {
        const deleteButton = document.createElement("button");
        deleteButton.className = "button button-danger";
        deleteButton.type = "button";
        deleteButton.textContent = "삭제";
        deleteButton.addEventListener("click", () => deleteProject(project));
        actions.append(deleteButton);
      }
    }
    if (isAdmin()) {
      const historyButton = document.createElement("button");
      historyButton.className = "button button-secondary";
      historyButton.type = "button";
      historyButton.textContent = "이력";
      historyButton.addEventListener("click", () => openProjectHistory(project));
      actions.append(historyButton);
    }
    card.append(detail, actions);
    projectBrowserList.append(card);
  });
}

async function openProjectBrowser() {
  showingDeletedProjects = false;
  renderProjectFilters();
  projectDialog.showModal();
  await loadProjects();
}

async function openProjectHistory(project) {
  if (!isAdmin()) return;
  projectHistoryDescription.textContent = `“${project.name}” 프로젝트 · 최근 변경 50건`;
  projectHistoryList.replaceChildren();
  const loading = document.createElement("p");
  loading.className = "empty-note";
  loading.textContent = "변경 이력을 불러오는 중입니다.";
  projectHistoryList.append(loading);
  projectHistoryDialog.showModal();

  try {
    const records = await historyApi.listProjectHistory(project.id);
    if (!Array.isArray(records)) throw new Error("변경 이력 응답 형식이 올바르지 않습니다.");
    projectHistoryList.replaceChildren();
    if (records.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-note";
      empty.textContent = "저장된 변경 이력이 없습니다.";
      projectHistoryList.append(empty);
      return;
    }

    const labels = {
      name: "프로젝트명",
      venue: "장소",
      event_date: "행사 날짜",
      contact_name: "담당자",
      wall_width: "월 가로",
      wall_height: "월 세로",
      panel_type: "패널 규격",
      materials: "준비 자재",
      deleted_at: "삭제 상태",
      deleted_by: "삭제 담당자",
    };
    records.forEach((record) => {
      const entry = document.createElement("article");
      entry.className = "project-history-entry";
      const heading = document.createElement("div");
      heading.className = "project-history-heading";
      const actor = document.createElement("strong");
      actor.textContent = record.changed_by_email || "계정 정보 없음";
      const timestamp = document.createElement("time");
      timestamp.dateTime = record.changed_at;
      timestamp.textContent = new Intl.DateTimeFormat("ko-KR", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(record.changed_at));
      heading.append(actor, timestamp);

      const fields = document.createElement("p");
      fields.textContent = (record.changed_fields || []).map((field) => labels[field] || field).join(" · ");
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "변경 전 / 후 데이터 보기";
      const before = document.createElement("pre");
      before.textContent = JSON.stringify(record.before_data, null, 2) || "null";
      const after = document.createElement("pre");
      after.textContent = JSON.stringify(record.after_data, null, 2);
      const beforeLabel = document.createElement("strong");
      beforeLabel.textContent = "변경 전";
      const afterLabel = document.createElement("strong");
      afterLabel.textContent = "변경 후";
      details.append(summary, beforeLabel, before, afterLabel, after);
      entry.append(heading, fields, details);
      projectHistoryList.append(entry);
    });
  } catch (error) {
    projectHistoryList.replaceChildren();
    const failure = document.createElement("p");
    failure.className = "empty-note";
    failure.textContent = `변경 이력을 불러오지 못했습니다: ${error.message}`;
    projectHistoryList.append(failure);
  }
}

function setProjectForm(project) {
  document.querySelector("#project-name").value = project.name ?? "";
  document.querySelector("#venue").value = project.venue ?? "";
  document.querySelector("#event-date").value = project.event_date ?? "";
  document.querySelector("#contact-name").value = project.contact_name ?? "";
  widthInput.value = String(project.wall_width);
  heightInput.value = String(project.wall_height);
  applyTechnicalSettings(project.technical_settings);
  const panelType = ["standard", "square", "mixed"].includes(project.panel_type)
    ? project.panel_type
    : "standard";
  panelOptions.forEach((option) => {
    option.checked = option.value === panelType;
    option.closest(".panel-option").classList.toggle("selected", option.checked);
  });

  selectedMaterials = (Array.isArray(project.materials) ? project.materials : []).map((entry) => {
    const item = entry && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
    const unit = typeof item.unit === "string" ? item.unit : "";
    return {
      material: {
        id: item.id ?? null,
        name: typeof item.name === "string" ? item.name : "[자재명 확인 필요]",
        category: typeof item.category === "string" && item.category ? item.category : "기타",
        unit,
        notes: typeof item.notes === "string" ? item.notes : null,
        quantity_type: item.quantity_type || window.ProjectData.inferQuantityType(unit),
      },
      quantity: Number(item.quantity),
    };
  });

  updateProjectDetails();
  renderSelectedMaterials();
  updateCalculator();
  renderInventoryComparison();
  void loadProjectEquipment().catch((error) => {
    setProjectStatus(`프로젝트 장비를 불러오지 못했습니다: ${error.message}`, "error");
  });
  activeProjectLabel.textContent = project.name;
  activeProjectVersion = Number(project.version) || 1;
  conflictProjectId = null;
  reloadLatestButton.hidden = true;
}

function getProjectPayload() {
  const nameInput = document.querySelector("#project-name");
  const name = nameInput.value.trim();
  nameInput.setCustomValidity(name ? "" : "프로젝트명을 입력해 주세요.");
  if (!name) {
    nameInput.reportValidity();
    return null;
  }
  if (!currentCalculation) {
    widthInput.reportValidity();
    heightInput.reportValidity();
    return null;
  }
  const powerFields = [
    "#power-max-watts",
    "#power-average-watts",
    "#power-voltage",
    "#power-circuit-amps",
    "#power-reserve-percent",
  ];
  if (document.querySelector("#power-phase").value === "three") powerFields.push("#power-factor");
  const completePowerInput = powerFields.every((selector) => document.querySelector(selector).value !== "");
  if (completePowerInput) {
    const power = window.AdvancedCalculators.calculatePower({
      panelCount: currentCalculation.panelCount,
      maxWattsPerPanel: Number(document.querySelector("#power-max-watts").value),
      averageWattsPerPanel: Number(document.querySelector("#power-average-watts").value),
      voltage: Number(document.querySelector("#power-voltage").value),
      phase: document.querySelector("#power-phase").value,
      powerFactor: Number(document.querySelector("#power-factor").value),
      circuitAmps: Number(document.querySelector("#power-circuit-amps").value),
      reservePercent: Number(document.querySelector("#power-reserve-percent").value),
    });
    if (!power) {
      setProjectStatus("전력 계산 입력 사양을 확인해 주세요", "error");
      return null;
    }
  }
  const invalidSetting = Object.values(technicalSettingInputs)
    .map((selector) => document.querySelector(selector))
    .find((input) => !input.checkValidity());
  if (invalidSetting) {
    invalidSetting.reportValidity();
    setProjectStatus("기술 계산 입력값을 확인해 주세요", "error");
    return null;
  }
  if (!getWiringCounts()) {
    setProjectStatus("배선 수량과 예비율 입력값을 확인해 주세요", "error");
    return null;
  }

  const projectMaterials = selectedMaterials.map(({ material, quantity }) => ({
    id: material.id,
    name: material.name,
    category: material.category,
    unit: material.unit,
    notes: material.notes,
    quantity_type: material.quantity_type || window.ProjectData.inferQuantityType(material.unit),
    quantity,
  }));
  const invalidMaterial = projectMaterials.find((item) => (
    !item.name.trim()
    || !item.unit.trim()
    || !window.ProjectData.isValidQuantity(item.quantity, item.quantity_type)
  ));
  if (invalidMaterial) {
    setProjectStatus(`${invalidMaterial.name || "자재"} 수량 또는 단위가 올바르지 않습니다`, "error");
    return null;
  }

  return {
    name,
    venue: document.querySelector("#venue").value.trim() || null,
    event_date: document.querySelector("#event-date").value || null,
    contact_name: document.querySelector("#contact-name").value.trim() || null,
    wall_width: currentCalculation.wallWidth,
    wall_height: currentCalculation.wallHeight,
    panel_type: currentCalculation.panelType,
    materials: projectMaterials,
    technical_settings: getTechnicalSettings(),
  };
}

async function loadProjects({ append = false } = {}) {
  if (!accessToken) return false;
  if (showingDeletedProjects && !isAdmin()) return false;
  const sequence = ++projectRequestSequence;
  const target = showingDeletedProjects ? deletedProjects : savedProjects;
  const offset = append ? target.length : 0;
  projectLoading = true;
  renderProjectList();
  setProjectStatus("프로젝트 목록 불러오는 중", "loading");

  try {
    const result = await projectApi.list({
      search: projectSearchInput.value,
      date: projectDateFilter.value,
      contact: projectContactFilter.value.trim(),
      deleted: showingDeletedProjects,
      offset,
      limit: PROJECT_PAGE_SIZE,
    });
    if (sequence !== projectRequestSequence) return false;
    if (!Array.isArray(result.data)) {
      throw new Error("DB에서 프로젝트 목록 형식이 올바르지 않습니다.");
    }
    const total = window.ProjectData.parseContentRange(result.headers.get("content-range"));
    if (total === null) {
      throw new Error("프로젝트 검색 결과 수를 확인할 수 없습니다. 데이터베이스 설정을 확인해 주세요.");
    }
    const nextProjects = append
      ? [...target, ...result.data.filter((project) => !target.some((item) => item.id === project.id))]
      : result.data;
    if (showingDeletedProjects) {
      deletedProjects = nextProjects;
      deletedProjectTotal = total;
    } else {
      savedProjects = nextProjects;
      savedProjectTotal = total;
    }
    renderProjectFilters();
    renderProjectList();
    setProjectStatus(
      `${formatNumber(nextProjects.length)} / ${formatNumber(total)}개 프로젝트 · 최신 수정순`,
      "success",
    );
    return true;
  } catch (error) {
    if (sequence !== projectRequestSequence) return false;
    setProjectStatus("프로젝트 목록을 불러오지 못했습니다", "error");
    setDbStatus(error.message, "error");
    return false;
  } finally {
    if (sequence === projectRequestSequence) {
      projectLoading = false;
      renderProjectList();
    }
  }
}

async function loadDeletedProjects() {
  if (!isAdmin()) return false;
  const previousMode = showingDeletedProjects;
  showingDeletedProjects = true;
  const loaded = await loadProjects();
  showingDeletedProjects = previousMode;
  renderProjectList();
  if (!loaded) throw new Error("삭제된 프로젝트 목록을 새로고침하지 못했습니다.");
  return loaded;
}

async function saveProject({ duplicateFrom = null } = {}) {
  if (!accessToken) {
    setProjectStatus("프로젝트 저장에는 로그인이 필요합니다", "error");
    return;
  }

  const shouldUpdate = duplicateFrom === null && activeProjectId !== null;
  const payload = duplicateFrom
    ? {
      name: duplicateFrom.name,
      venue: duplicateFrom.venue,
      event_date: duplicateFrom.event_date,
      contact_name: duplicateFrom.contact_name,
      wall_width: Number(duplicateFrom.wall_width),
      wall_height: Number(duplicateFrom.wall_height),
      panel_type: duplicateFrom.panel_type,
      materials: Array.isArray(duplicateFrom.materials) ? duplicateFrom.materials : [],
      technical_settings: duplicateFrom.technical_settings || {},
    }
    : getProjectPayload();
  if (!payload) return;

  if (duplicateFrom) {
    payload.name = `${duplicateFrom.name} (복사본)`.slice(0, 80);
    const invalidMaterial = payload.materials.find((item) => (
      !item
      || typeof item.name !== "string"
      || !item.name.trim()
      || typeof item.unit !== "string"
      || !item.unit.trim()
      || !window.ProjectData.isValidQuantity(
        Number(item.quantity),
        item.quantity_type || window.ProjectData.inferQuantityType(item.unit),
      )
    ));
    if (invalidMaterial) {
      setProjectStatus("복사할 프로젝트에 올바르지 않은 자재 수량이 포함되어 있습니다", "error");
      return;
    }
  }

  const saveButton = document.querySelector("#save-project-button");
  saveButton.disabled = true;
  setProjectStatus(duplicateFrom ? "프로젝트 복사 중" : "프로젝트 저장 중", "loading");

  try {
    const saved = await projectApi.save(
      payload,
      shouldUpdate ? { id: activeProjectId, version: activeProjectVersion } : null,
    );
    if (shouldUpdate && Array.isArray(saved) && saved.length === 0) {
      const conflict = new Error("다른 사용자가 이 프로젝트를 먼저 수정했습니다. 최신 버전을 확인하세요.");
      conflict.code = "PROJECT_CONFLICT";
      throw conflict;
    }
    if (!Array.isArray(saved) || saved.length !== 1) {
      throw new Error("저장된 프로젝트를 확인할 수 없습니다.");
    }

    const project = saved[0];
    const refreshed = await loadProjects();
    if (duplicateFrom) {
      setProjectStatus(
        refreshed ? `“${project.name}” 프로젝트를 복사했습니다` : "복사는 완료했지만 프로젝트 목록을 새로고침하지 못했습니다",
        refreshed ? "success" : "error",
      );
    } else {
      activeProjectId = project.id;
      setProjectForm(project);
      setProjectStatus(
        refreshed ? "프로젝트를 저장했습니다" : "저장은 완료했지만 프로젝트 목록을 새로고침하지 못했습니다",
        refreshed ? "success" : "error",
      );
    }
  } catch (error) {
    if (error.code === "PROJECT_CONFLICT") {
      conflictProjectId = activeProjectId;
      reloadLatestButton.hidden = false;
      setProjectStatus(error.message, "error");
    } else {
      setProjectStatus(duplicateFrom ? "프로젝트를 복사하지 못했습니다" : "프로젝트를 저장하지 못했습니다", "error");
    }
    setDbStatus(error.message, "error");
  } finally {
    saveButton.disabled = false;
    updateProjectControls();
  }
}

function startNewProject() {
  activeProjectId = null;
  activeProjectVersion = null;
  conflictProjectId = null;
  reloadLatestButton.hidden = true;
  showingDeletedProjects = false;
  projectDialog.close();
  projectSearchInput.value = "";
  projectDateFilter.value = "";
  projectContactFilter.value = "";
  activeProjectLabel.textContent = "새 프로젝트";
  document.querySelector("#project-name").value = "";
  document.querySelector("#venue").value = "";
  document.querySelector("#event-date").value = "";
  document.querySelector("#contact-name").value = "";
  widthInput.value = "4";
  heightInput.value = "3";
  panelOptions.forEach((option) => {
    option.checked = option.value === "standard";
    option.closest(".panel-option").classList.toggle("selected", option.checked);
  });
  selectedMaterials = [];
  resetTechnicalSettings();
  projectEquipment = [];
  updateProjectDetails();
  renderSelectedMaterials();
  renderInventory();
  updateCalculator();
  updateProjectControls();
  setProjectStatus("새 프로젝트 작성 중", "neutral");
}

function loadProject(project) {
  activeProjectId = project.id;
  setProjectForm(project);
  projectDialog.close();
  setProjectStatus(`“${project.name}” 프로젝트를 불러왔습니다`, "success");
}

async function deleteProject(project) {
  if (!isAdmin()) {
    setProjectStatus("프로젝트 삭제는 관리자만 할 수 있습니다", "error");
    return;
  }
  if (!window.confirm(`“${project.name}” 프로젝트를 삭제할까요? 휴지통에서 관리자가 복구할 수 있습니다.`)) {
    return;
  }

  setProjectStatus("프로젝트 삭제 중", "loading");
  try {
    const deleted = await projectApi.softDelete(project, currentUser.id);
    if (!Array.isArray(deleted) || deleted.length !== 1) {
      throw new Error("프로젝트가 이미 변경되었거나 삭제되었습니다. 목록을 새로고침해 주세요.");
    }
    savedProjectTotal = Math.max(0, savedProjectTotal - 1);
    if (activeProjectId === project.id) {
      startNewProject();
    }
    await loadProjects();
    setProjectStatus("프로젝트를 휴지통으로 이동했습니다", "success");
  } catch (error) {
    setProjectStatus("프로젝트를 삭제하지 못했습니다", "error");
    setDbStatus(error.message, "error");
  }
}

async function restoreProject(project) {
  if (!isAdmin()) return;
  if (!window.confirm(`“${project.name}” 프로젝트를 복구할까요?`)) return;
  setProjectStatus("프로젝트 복구 중", "loading");
  try {
    const restored = await projectApi.restore(project);
    if (!Array.isArray(restored) || restored.length !== 1) {
      throw new Error("프로젝트를 복구하지 못했습니다. 목록을 새로고침해 주세요.");
    }
    deletedProjectTotal = Math.max(0, deletedProjectTotal - 1);
    await loadProjects();
    setProjectStatus(`“${project.name}” 프로젝트를 복구했습니다`, "success");
  } catch (error) {
    setProjectStatus("프로젝트를 복구하지 못했습니다", "error");
    setDbStatus(error.message, "error");
  }
}

async function reloadLatestProject() {
  if (!conflictProjectId) return;
  if (!window.confirm("현재 화면에서 저장하지 않은 변경 내용은 사라집니다. 최신 버전을 불러올까요?")) return;
  try {
    const records = await projectApi.getActive(conflictProjectId);
    if (!Array.isArray(records) || records.length !== 1) {
      throw new Error("최신 프로젝트를 찾을 수 없습니다.");
    }
    savedProjects = savedProjects.map((item) => item.id === records[0].id ? records[0] : item);
    loadProject(records[0]);
    renderProjectFilters();
    renderProjectList();
    setProjectStatus("최신 프로젝트 버전을 불러왔습니다", "success");
  } catch (error) {
    setProjectStatus("최신 프로젝트를 불러오지 못했습니다", "error");
    setDbStatus(error.message, "error");
  }
}

function syncPanelSelection() {
  panelOptions.forEach((option) => {
    option.checked = option.checked;
    option.closest(".panel-option")?.classList.toggle("selected", option.checked);
  });
  const mixed = document.querySelector('input[name="panel-size"]:checked')?.value === "mixed";
  document.querySelector("#mixed-square-position-field").hidden = !mixed;
}

function updateCalculator() {
  const wallWidth = Number(widthInput.value);
  const wallHeight = Number(heightInput.value);
  const validWidth = Number.isFinite(wallWidth) && wallWidth >= 0.1 && wallWidth <= MAX_DIMENSION;
  const validHeight = Number.isFinite(wallHeight) && wallHeight >= 0.1 && wallHeight <= MAX_DIMENSION;
  const valid = validWidth && validHeight;

  widthInput.setCustomValidity(validWidth ? "" : "0.1m에서 100m 사이로 입력해 주세요.");
  heightInput.setCustomValidity(validHeight ? "" : "0.1m에서 100m 사이로 입력해 주세요.");
  widthInput.setAttribute("aria-invalid", String(!validWidth));
  heightInput.setAttribute("aria-invalid", String(!validHeight));
  document.querySelector("#input-error").hidden = valid;

  if (!valid) {
    clearInvalidResults();
    return;
  }

  const panelType = document.querySelector('input[name="panel-size"]:checked').value;
  const squarePosition = document.querySelector("#mixed-square-position").value;
  const wall = window.LedCalculator.calculateWall({ wallWidth, wallHeight, panelType, squarePosition });
  if (!wall) {
    clearInvalidResults();
    return;
  }
  currentCalculation = { wallWidth, wallHeight, ...wall };
  document.querySelector("#power-infeed-count").max = String(currentCalculation.panelCount);
  const {
    columns,
    rows,
    panelCount,
    boxCount,
    installedWidth,
    installedHeight,
    resolutionWidth,
    resolutionHeight,
    jumperCount,
    panelSize,
    standardPanelCount,
    squarePanelCount,
    standardBoxCount,
    squareBoxCount,
  } = currentCalculation;

  document.querySelector("#panel-count").textContent = formatNumber(panelCount);
  document.querySelector("#box-count").textContent = formatNumber(boxCount);
  document.querySelector("#panel-layout").textContent = panelType === "mixed"
    ? `세로형 ${formatNumber(standardPanelCount)}장 · 정사각형 ${formatNumber(squarePanelCount)}장`
    : `가로 ${formatNumber(columns)}장 × 세로 ${formatNumber(rows)}장`;
  document.querySelector("#coverage-size").textContent = `${formatMeters(installedWidth)} × ${formatMeters(installedHeight)}`;
  document.querySelector("#screen-resolution").textContent = `${formatNumber(resolutionWidth)} × ${formatNumber(resolutionHeight)}`;
  document.querySelector("#pixel-count").textContent = formatNumber(currentCalculation.pixelCount);
  document.querySelector("#jumper-count").textContent = `${formatNumber(jumperCount)}개씩`;
  document.querySelector("#board-dimensions").textContent = `${formatNumber(columns)}열 × ${formatNumber(rows)}행`;

  document.querySelector("#print-wall-size").textContent = `${formatMeters(wallWidth)} × ${formatMeters(wallHeight)}`;
  document.querySelector("#print-coverage-size").textContent = `실제 설치 ${formatMeters(installedWidth)} × ${formatMeters(installedHeight)}`;
  document.querySelector("#print-cabinet-layout").textContent = panelSize;
  document.querySelector("#print-cabinet-count").textContent = panelType === "mixed"
    ? `세로형 ${formatNumber(standardPanelCount)}장 · 정사각형 ${formatNumber(squarePanelCount)}장`
    : `${formatNumber(columns)}열 × ${formatNumber(rows)}행 · ${formatNumber(panelCount)}장`;
  document.querySelector("#print-resolution").textContent = `${formatNumber(resolutionWidth)} × ${formatNumber(resolutionHeight)} px`;
  document.querySelector("#print-pixel-count").textContent = formatNumber(currentCalculation.pixelCount);
  document.querySelector("#print-box-count").textContent = panelType === "mixed"
    ? `세로형 ${formatNumber(standardBoxCount)}박스 · 정사각형 ${formatNumber(squareBoxCount)}박스 · 합계 ${formatNumber(boxCount)}박스`
    : `${formatNumber(boxCount)}박스 · 박스당 ${BOX_CAPACITY}장`;

  updateCheckerboard(columns, rows, currentCalculation.panelWidth / currentCalculation.panelHeight);
  renderConnectionDiagrams();
  renderAdvancedCalculations();
  renderPackingList();
}

function createTableCell(text, className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = text;
  return cell;
}

function renderPackingList() {
  const body = document.querySelector("#packing-list");
  body.replaceChildren();

  const items = [];
  if (currentCalculation) {
    const wiringCounts = getWiringCounts();
    const dataCount = wiringCounts?.data.totalCount ?? currentCalculation.jumperCount;
    const powerCount = wiringCounts?.power.totalCount ?? currentCalculation.jumperCount;
    items.push(
      {
        category: "자동 산정",
        name: "이더콘 케이블 (단선)",
        specification: "패널 간 데이터 점퍼 · 예비율 반영",
        quantity: dataCount,
        unit: "개",
      },
      {
        category: "자동 산정",
        name: "파워콘 케이블 (단선)",
        specification: "패널 간 전원 점퍼 · 예비율 반영",
        quantity: powerCount,
        unit: "개",
      },
    );
    const leadCount = Number(document.querySelector("#controller-lead-count").value);
    const infeedCount = Number(document.querySelector("#power-infeed-count").value);
    if (Number.isInteger(leadCount) && leadCount > 0) {
      items.push({
        category: "자동 산정",
        name: "컨트롤러 연결 장선",
        specification: "포트와 LED 월 사이 연결",
        quantity: leadCount,
        unit: "개",
      });
    }
    if (Number.isInteger(infeedCount) && infeedCount > 0) {
      items.push({
        category: "자동 산정",
        name: "전원 인입선",
        specification: "현장 분전반에서 LED 월로 연결",
        quantity: infeedCount,
        unit: "개",
      });
    }
  }

  const nonzeroItems = items.filter((item) => item.quantity > 0);
  selectedMaterials.forEach(({ material, quantity }) => {
    nonzeroItems.push({
      category: material.category,
      name: material.name,
      specification: material.notes || "—",
      quantity,
      unit: material.unit,
    });
  });

  nonzeroItems.forEach((item, index) => {
    const row = document.createElement("tr");
    row.append(
      createTableCell(String(index + 1), "col-index"),
      createTableCell(item.category),
      createTableCell(item.name, "item-name"),
      createTableCell(item.specification),
      createTableCell(`${formatNumber(item.quantity)} ${item.unit}`, "col-quantity"),
      createTableCell("", "col-check"),
    );
    const check = document.createElement("span");
    check.className = "print-check";
    check.setAttribute("aria-label", "현장 확인");
    row.lastElementChild.append(check);
    body.append(row);
  });

  document.querySelector("#print-item-count").textContent = `총 ${formatNumber(nonzeroItems.length)}개 항목`;
}

function renderMaterialSelection() {
  const selectedId = catalogSelect.value;
  catalogSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  const filteredMaterials = getFilteredMaterials();
  placeholder.textContent = catalogMaterials.length
    ? filteredMaterials.length ? "자재를 선택하세요" : "검색 조건에 맞는 자재가 없습니다"
    : "등록된 자재가 없습니다";
  catalogSelect.append(placeholder);

  filteredMaterials.forEach((material) => {
    const option = document.createElement("option");
    option.value = material.id;
    option.textContent = `${material.name} · ${material.unit}`;
    catalogSelect.append(option);
  });
  if (filteredMaterials.some((material) => material.id === selectedId)) {
    catalogSelect.value = selectedId;
  } else {
    catalogSelect.value = "";
  }
  updateMaterialQuantityInput();
  catalogSelect.disabled = accessToken === null || filteredMaterials.length === 0;
  addMaterialButton.disabled = catalogSelect.disabled;
}

function updateMaterialQuantityInput() {
  const material = catalogMaterials.find((item) => item.id === catalogSelect.value);
  const quantityType = material?.quantity_type || window.ProjectData.inferQuantityType(material?.unit);
  materialQuantityInput.step = quantityType === "decimal" ? "any" : "1";
  materialQuantityInput.min = quantityType === "decimal" ? "0.01" : "1";
  materialQuantityInput.inputMode = quantityType === "decimal" ? "decimal" : "numeric";
  if (quantityType === "integer" && !Number.isInteger(Number(materialQuantityInput.value))) {
    materialQuantityInput.value = "1";
  }
}

function renderCatalogMaterials() {
  const list = document.querySelector("#catalog-list");
  list.replaceChildren();

  const filteredMaterials = getFilteredMaterials();
  if (filteredMaterials.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = catalogMaterials.length
      ? "검색 조건에 맞는 자재가 없습니다."
      : accessToken ? "등록된 자재가 없습니다." : "로그인하면 DB 자재 목록을 관리할 수 있습니다.";
    list.append(empty);
    return;
  }

  filteredMaterials.forEach((material) => {
    const row = document.createElement("div");
    row.className = "catalog-item";
    const details = document.createElement("div");
    details.className = "catalog-item-details";
    const name = document.createElement("strong");
    name.textContent = material.name;
    const metadata = document.createElement("span");
    metadata.textContent = [material.category, material.unit, material.notes].filter(Boolean).join(" · ");
    details.append(name, metadata);

    const editButton = document.createElement("button");
    editButton.className = "button button-secondary catalog-edit";
    editButton.type = "button";
    editButton.textContent = "수정";
    editButton.setAttribute("aria-label", `${material.name} 자재 수정`);
    editButton.hidden = !isAdmin();
    editButton.disabled = !isAdmin();
    editButton.addEventListener("click", () => {
      editingMaterialId = material.id;
      document.querySelector("#catalog-name").value = material.name;
      document.querySelector("#catalog-category").value = material.category;
      document.querySelector("#catalog-unit").value = material.unit;
      document.querySelector("#catalog-notes").value = material.notes || "";
      catalogQuantityType.value = material.quantity_type || window.ProjectData.inferQuantityType(material.unit);
      catalogSubmitButton.textContent = "수정 내용 저장";
      catalogCancelButton.hidden = false;
      setDbStatus(`${material.name} 수정 중`, "loading");
      document.querySelector("#catalog-name").focus();
    });

    row.append(details);
    if (isAdmin()) {
      const actions = document.createElement("div");
      actions.className = "catalog-actions";
      const deleteButton = document.createElement("button");
      deleteButton.className = "button button-danger catalog-edit";
      deleteButton.type = "button";
      deleteButton.textContent = "삭제";
      deleteButton.setAttribute("aria-label", `${material.name} 자재 삭제`);
      deleteButton.addEventListener("click", () => deleteMaterial(material));
      actions.append(editButton, deleteButton);
      row.append(actions);
    }
    list.append(row);
  });
}

async function deleteMaterial(material) {
  if (!isAdmin()) return;
  if (!window.confirm(`“${material.name}” 자재를 DB에서 삭제할까요? 이미 저장된 프로젝트의 준비서 사본에는 영향이 없습니다.`)) {
    return;
  }
  try {
    const deleted = await materialsApi.remove(material.id);
    if (!Array.isArray(deleted) || deleted.length !== 1) {
      throw new Error("자재가 이미 삭제되었거나 변경 권한이 없습니다.");
    }
    catalogMaterials = catalogMaterials.filter((item) => item.id !== material.id);
    if (editingMaterialId === material.id) resetCatalogForm();
    renderMaterialFilters();
    renderMaterialSelection();
    renderCatalogMaterials();
    setDbStatus(`${material.name} 자재를 삭제했습니다`, "success");
  } catch (error) {
    setDbStatus("자재를 삭제하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  }
}

function resetCatalogForm() {
  editingMaterialId = null;
  catalogForm.reset();
  document.querySelector("#catalog-category").value = "기타";
  document.querySelector("#catalog-unit").value = "개";
  catalogQuantityType.value = "integer";
  catalogSubmitButton.textContent = "DB에 자재 저장";
  catalogCancelButton.hidden = true;
}

function renderSelectedMaterials() {
  const list = document.querySelector("#material-list");
  list.replaceChildren();

  if (selectedMaterials.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = "자재를 추가하면 인쇄 준비서에 포함됩니다.";
    list.append(empty);
    renderInventoryComparison();
    return;
  }

  selectedMaterials.forEach(({ material, quantity }, index) => {
    const item = document.createElement("div");
    item.className = "selected-material";
    const description = document.createElement("span");
    const validQuantity = window.ProjectData.isValidQuantity(quantity, material.quantity_type);
    description.textContent = `${material.name} · ${formatNumber(quantity)} ${material.unit}${validQuantity && material.unit ? "" : " · 수량 확인 필요"}`;
    const removeButton = document.createElement("button");
    removeButton.className = "remove-material";
    removeButton.type = "button";
    removeButton.textContent = "제거";
    removeButton.setAttribute("aria-label", `${material.name} 준비서에서 제거`);
    removeButton.addEventListener("click", () => {
      selectedMaterials.splice(index, 1);
      renderSelectedMaterials();
      renderPackingList();
    });
    item.append(description, removeButton);
    list.append(item);
  });
  renderInventoryComparison();
}

function updateAuthControls(isAuthenticated) {
  document.querySelector("#login-email").disabled = isAuthenticated || !isSupabaseConfigured();
  document.querySelector("#login-password").disabled = isAuthenticated || !isSupabaseConfigured();
  document.querySelector("#login-button").disabled = isAuthenticated || !isSupabaseConfigured();
  logoutButton.hidden = !isAuthenticated;
  catalogSubmitButton.disabled = !isAuthenticated || !isAdmin();
  catalogQuantityType.disabled = !isAdmin();
  document.querySelector("#catalog-name").disabled = !isAdmin();
  document.querySelector("#catalog-category").disabled = !isAdmin();
  document.querySelector("#catalog-unit").disabled = !isAdmin();
  document.querySelector("#catalog-notes").disabled = !isAdmin();
  catalogCancelButton.disabled = !isAdmin();
  document.querySelector("#controller-model-form").hidden = !isAdmin();
  document.querySelector("#inventory-item-form").hidden = !isAdmin();
  renderMaterialSelection();
  renderCatalogMaterials();
  updateProjectControls();
}

async function loadCatalog() {
  setDbStatus("DB 자재 불러오는 중", "loading");
  try {
    const records = await materialsApi.list();
    if (!Array.isArray(records)) {
      throw new Error("DB에서 자재 목록 형식이 올바르지 않습니다.");
    }
    catalogMaterials = records;
    renderMaterialFilters();
    renderMaterialSelection();
    renderCatalogMaterials();
    setDbStatus(`자재 ${formatNumber(catalogMaterials.length)}종 연결됨`, "success");
    databaseHelp.textContent = "자재를 추가하고 준비서에 필요한 수량을 담을 수 있습니다.";
    return true;
  } catch (error) {
    setDbStatus("자재 목록을 불러오지 못했습니다", "error");
    databaseHelp.textContent = error.message;
    return false;
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const email = document.querySelector("#login-email").value.trim();
  const password = document.querySelector("#login-password").value;
  const loginButton = document.querySelector("#login-button");

  loginButton.disabled = true;
  setDbStatus("로그인 중", "loading");
  databaseHelp.textContent = "Supabase 계정을 확인하고 있습니다...";
  try {
    const session = await window.AppAuth.signIn(email, password);
    document.querySelector("#login-password").value = "";
    await applyAuthSession(session);
  } catch (error) {
    setDbStatus("로그인하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  } finally {
    loginButton.disabled = accessToken !== null || !isSupabaseConfigured();
  }
}

async function handleCatalogSubmit(event) {
  event.preventDefault();
  if (!isAdmin()) {
    setDbStatus("자재를 수정하려면 관리자 권한이 필요합니다", "error");
    return;
  }

  const submitButton = catalogSubmitButton;
  const materialId = editingMaterialId;
  const isEditing = materialId !== null;
  submitButton.disabled = true;
  setDbStatus(isEditing ? "자재 수정 중" : "자재 저장 중", "loading");
  const material = {
    name: document.querySelector("#catalog-name").value.trim(),
    category: document.querySelector("#catalog-category").value.trim() || "기타",
    unit: document.querySelector("#catalog-unit").value.trim(),
    quantity_type: catalogQuantityType.value,
    notes: document.querySelector("#catalog-notes").value.trim() || null,
  };
  const nameInput = document.querySelector("#catalog-name");
  const unitInput = document.querySelector("#catalog-unit");
  nameInput.setCustomValidity(material.name ? "" : "자재명을 입력해 주세요.");
  unitInput.setCustomValidity(material.unit ? "" : "단위를 입력해 주세요.");
  if (!material.name || !material.unit || !["integer", "decimal"].includes(material.quantity_type)) {
    setDbStatus("자재명, 단위와 수량 입력 방식을 확인해 주세요", "error");
    (material.name ? unitInput : nameInput).reportValidity();
    submitButton.disabled = false;
    return;
  }
  const normalizedName = material.name.toLocaleLowerCase("ko").replace(/\s+/g, " ");
  const duplicate = catalogMaterials.find((item) => (
    item.id !== materialId
    && item.name.toLocaleLowerCase("ko").replace(/\s+/g, " ") === normalizedName
  ));
  if (duplicate && !window.confirm(`“${duplicate.name}” 자재와 이름이 같습니다. 중복으로 저장할까요?`)) {
    setDbStatus("자재 저장을 취소했습니다", "neutral");
    submitButton.disabled = false;
    return;
  }

  try {
    const saved = await materialsApi.save(material, isEditing ? materialId : null);
    if (!Array.isArray(saved) || saved.length !== 1) {
      throw new Error(isEditing ? "수정된 자재를 찾지 못했습니다." : "저장된 자재 응답을 확인할 수 없습니다.");
    }

    const savedMaterial = saved[0];
    if (isEditing) {
      catalogMaterials = catalogMaterials.map((item) => item.id === materialId ? savedMaterial : item);
      selectedMaterials.forEach((item) => {
        if (item.material.id === materialId) item.material = savedMaterial;
      });
    } else {
      catalogMaterials.push(savedMaterial);
    }
    catalogMaterials.sort((left, right) => left.category.localeCompare(right.category, "ko") || left.name.localeCompare(right.name, "ko"));
    resetCatalogForm();
    renderMaterialFilters();
    renderMaterialSelection();
    renderCatalogMaterials();
    renderSelectedMaterials();
    renderPackingList();
    if (!isEditing) catalogSelect.value = savedMaterial.id;
    setDbStatus(isEditing ? "자재 정보를 수정했습니다" : "새 자재를 DB에 저장했습니다", "success");
    databaseHelp.textContent = `${savedMaterial.name} 자재를 준비서에서 사용할 수 있습니다.`;
  } catch (error) {
    setDbStatus(isEditing ? "자재를 수정하지 못했습니다" : "자재를 저장하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  } finally {
    submitButton.disabled = accessToken === null || !isAdmin();
  }
}

function renderRoleUsers(users) {
  roleUserList.replaceChildren();
  if (users.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = "등록된 사용자 계정이 없습니다.";
    roleUserList.append(empty);
    return;
  }

  users.forEach((user) => {
    const row = document.createElement("div");
    row.className = "role-user-row";
    const email = document.createElement("span");
    email.className = "role-user-email";
    email.textContent = user.email || user.user_id;
    const role = document.createElement("select");
    role.setAttribute("aria-label", `${email.textContent} 역할`);
    role.append(makeOption("직원", "staff"), makeOption("관리자", "admin"));
    role.value = user.role;
    role.disabled = user.user_id === currentUser?.id;
    const saveButton = document.createElement("button");
    saveButton.className = "button button-secondary catalog-edit";
    saveButton.type = "button";
    saveButton.textContent = "역할 저장";
    saveButton.disabled = role.disabled;
    saveButton.addEventListener("click", () => updateUserRole(user, role.value, saveButton));
    row.append(email, role, saveButton);
    roleUserList.append(row);
  });
}

async function loadRoleUsers() {
  if (!isAdmin()) {
    roleUserList.replaceChildren();
    return true;
  }
  roleUserList.replaceChildren();
  const loading = document.createElement("p");
  loading.className = "empty-note";
  loading.textContent = "사용자 역할을 불러오는 중입니다.";
  roleUserList.append(loading);
  const users = await roleApi.list();
  if (!Array.isArray(users)) {
    throw new Error("사용자 역할 목록 형식이 올바르지 않습니다.");
  }
  renderRoleUsers(users);
  return true;
}

async function updateUserRole(user, role, button) {
  if (!isAdmin() || user.user_id === currentUser?.id) return;
  button.disabled = true;
  try {
    const updated = await roleApi.update(user.user_id, role);
    if (!Array.isArray(updated) || updated.length !== 1) {
      throw new Error("사용자 역할을 변경하지 못했습니다.");
    }
    await loadRoleUsers();
    setDbStatus(`${updated[0].email || "사용자"} 역할을 변경했습니다`, "success");
  } catch (error) {
    setDbStatus("사용자 역할을 변경하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

async function exportBackup() {
  if (!accessToken || !isAdmin()) return;
  setDbStatus("백업 준비 중", "loading");
  const backup = await backupApi.exportFull();
  const validation = window.Backup.validate(backup);
  if (!validation.valid) {
    throw new Error(`서버 백업 데이터 검증 실패: ${validation.errors.join(" ")}`);
  }
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json;charset=utf-8" });
  if (blob.size > 10 * 1024 * 1024) {
    throw new Error("백업 파일이 10MB를 초과해 다운로드할 수 없습니다.");
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ledwallcalculator-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  setDbStatus("프로젝트·자재·컨트롤러·재고 JSON 백업을 다운로드했습니다", "success");
}

async function restoreBackupFile(file) {
  if (!isAdmin()) {
    setDbStatus("백업 복원은 관리자만 할 수 있습니다", "error");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("백업 파일은 10MB 이하여야 합니다.");
  }

  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    throw new Error("JSON 파일을 읽을 수 없습니다. 올바른 백업 파일인지 확인해 주세요.");
  }
  const validation = window.Backup.validate(backup);
  if (!validation.valid) {
    throw new Error(`백업 파일 검증 실패: ${validation.errors.join(" ")}`);
  }
  if (!window.confirm(
    `프로젝트 ${formatNumber(backup.projects.length)}개, 자재 ${formatNumber(backup.materials.length)}개, 컨트롤러 ${formatNumber(backup.controllerModels?.length || 0)}개, 재고 ${formatNumber(backup.inventoryItems?.length || 0)}개를 복원할까요?\n같은 ID의 데이터는 덮어쓰며, DB 제약 조건 위반 시 전체 복원이 취소됩니다.`,
  )) {
    return;
  }

  setDbStatus("백업 복원 중", "loading");
  const result = await backupApi.restore(backup);
  const restoreResult = Array.isArray(result) ? result[0] : result;
  if (!restoreResult || typeof restoreResult !== "object") {
    throw new Error("복원 결과를 확인할 수 없습니다.");
  }
  const [catalogLoaded, projectsLoaded, controllersLoaded, inventoryLoaded, equipmentLoaded] = await Promise.all([
    loadCatalog(),
    loadProjects(),
    loadControllerModels(),
    loadInventoryItems(),
    loadProjectEquipment(),
  ]);
  if (!catalogLoaded || !projectsLoaded || !controllersLoaded || !inventoryLoaded || !equipmentLoaded) {
    setDbStatus("백업 복원은 완료했지만 목록 새로고침에 실패했습니다", "error");
    databaseHelp.textContent = "페이지를 새로고침해 복원된 데이터를 확인해 주세요.";
    return;
  }
  if (isAdmin()) {
    try {
      await loadDeletedProjects();
    } catch (error) {
      setDbStatus("백업 복원은 완료했지만 휴지통을 새로고침하지 못했습니다", "error");
      databaseHelp.textContent = error.message;
      return;
    }
  }
  setDbStatus(
    `복원 완료 · 프로젝트 ${formatNumber(restoreResult.projects ?? backup.projects.length)}개, 자재 ${formatNumber(restoreResult.materials ?? backup.materials.length)}개, 컨트롤러 ${formatNumber(restoreResult.controllerModels ?? backup.controllerModels?.length ?? 0)}개, 재고 ${formatNumber(restoreResult.inventoryItems ?? backup.inventoryItems?.length ?? 0)}개`,
    "success",
  );
}

async function handleBackupFileChange() {
  const file = backupFileInput.files?.[0];
  if (!file) return;
  try {
    await restoreBackupFile(file);
  } catch (error) {
    setDbStatus("백업을 복원하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  } finally {
    backupFileInput.value = "";
  }
}

function addSelectedMaterial() {
  const material = catalogMaterials.find((item) => item.id === catalogSelect.value);
  const quantity = Number(materialQuantityInput.value);
  const quantityType = material?.quantity_type || window.ProjectData.inferQuantityType(material?.unit);
  if (!material) {
    setDbStatus("준비서에 추가할 자재를 선택하세요", "error");
    return;
  }
  if (!window.ProjectData.isValidQuantity(quantity, quantityType)) {
    materialQuantityInput.setCustomValidity(
      quantityType === "integer"
        ? "1 이상의 정수 수량을 입력해 주세요. 최대 수량은 1,000,000입니다."
        : "0보다 크고 1,000,000 이하인 수량을 입력해 주세요.",
    );
    materialQuantityInput.reportValidity();
    materialQuantityInput.setCustomValidity("");
    return;
  }

  const existing = selectedMaterials.find((item) => item.material.id === material.id);
  const newQuantity = (existing?.quantity || 0) + quantity;
  if (!window.ProjectData.isValidQuantity(newQuantity, quantityType)) {
    setDbStatus("합산 수량이 단위 규칙을 초과합니다", "error");
    return;
  }
  if (newQuantity > 10000 && !window.confirm(`${formatNumber(newQuantity)} ${material.unit}은 많은 수량입니다. 계속 추가할까요?`)) {
    return;
  }
  if (existing) {
    existing.quantity = newQuantity;
  } else {
    selectedMaterials.push({ material: { ...material, quantity_type: quantityType }, quantity });
  }
  renderSelectedMaterials();
  renderPackingList();
  materialQuantityInput.value = "1";
  setDbStatus(`${material.name} 자재를 준비서에 추가했습니다`, "success");
}

function clearAuthenticatedState(message = "로그아웃했습니다") {
  window.clearTimeout(projectSearchTimer);
  accessToken = null;
  currentUser = null;
  currentRole = null;
  loadingRoleForUser = null;
  loadedDataForUser = null;
  catalogMaterials = [];
  controllerModels = [];
  inventoryItems = [];
  projectEquipment = [];
  inventoryItems = [];
  projectEquipment = [];
  selectedControllerModelId = "";
  resetTechnicalSettings();
  selectedMaterials = [];
  savedProjects = [];
  deletedProjects = [];
  savedProjectTotal = 0;
  deletedProjectTotal = 0;
  projectRequestSequence += 1;
  projectLoading = false;
  roleUserList.replaceChildren();
  activeProjectId = null;
  activeProjectVersion = null;
  showingDeletedProjects = false;
  conflictProjectId = null;
  reloadLatestButton.hidden = true;
  sessionLabel.textContent = "로그인 필요";
  resetCatalogForm();
  appContent.hidden = true;
  accessScreen.hidden = false;
  renderMaterialSelection();
  renderMaterialFilters();
  renderCatalogMaterials();
  renderProjectFilters();
  renderProjectList();
  renderSelectedMaterials();
  renderPackingList();
  updateAuthControls(false);
  setDbStatus(message, "neutral");
  databaseHelp.textContent = "Supabase 계정으로 로그인해 준비서 작성을 시작하세요.";
}

async function handleLogout() {
  let notice = null;
  try {
    await window.AppAuth.signOut();
  } catch (error) {
    notice = `서버 로그아웃 상태를 확인하지 못했습니다: ${error.message}`;
    try {
      window.AppAuth.clearLocalSession();
    } catch (storageError) {
      notice += ` ${storageError.message}`;
    }
  } finally {
    clearAuthenticatedState(notice ? "로그아웃 상태를 확인해 주세요" : "로그아웃했습니다");
    if (notice) databaseHelp.textContent = notice;
  }
}

async function applyAuthSession(session) {
  if (!session?.access_token || !session.user?.id) {
    if (accessToken !== null) clearAuthenticatedState("로그인 세션이 종료되었습니다");
    return;
  }

  const userId = session.user.id;
  const userChanged = currentUser?.id !== userId;
  if (userChanged) {
    currentRole = null;
    loadedDataForUser = null;
    catalogMaterials = [];
    controllerModels = [];
    selectedControllerModelId = "";
    savedProjects = [];
    deletedProjects = [];
    savedProjectTotal = 0;
    deletedProjectTotal = 0;
    projectRequestSequence += 1;
    roleUserList.replaceChildren();
    selectedMaterials = [];
    resetTechnicalSettings();
    activeProjectId = null;
    activeProjectVersion = null;
    conflictProjectId = null;
    activeProjectLabel.textContent = "새 프로젝트";
    document.querySelector("#project-name").value = "";
    document.querySelector("#venue").value = "";
    document.querySelector("#event-date").value = "";
    document.querySelector("#contact-name").value = "";
    widthInput.value = "4";
    heightInput.value = "3";
    panelOptions.forEach((option) => {
      option.checked = option.value === "standard";
      option.closest(".panel-option").classList.toggle("selected", option.checked);
    });
    resetCatalogForm();
    updateProjectDetails();
    updateCalculator();
    renderSelectedMaterials();
    renderProjectFilters();
    renderProjectList();
  }
  accessToken = session.access_token;
  currentUser = session.user;
  const roleLabel = currentRole === null ? "권한 확인 중" : currentRole === "admin" ? "관리자" : "직원";
  sessionLabel.textContent = `${session.user.email || "계정"} · ${roleLabel} · 자동 갱신`;
  accessScreen.hidden = true;
  appContent.hidden = false;
  document.querySelector("#login-password").value = "";

  if (loadingRoleForUser === userId) return;
  if (currentRole === null || loadedDataForUser !== userId) {
    loadingRoleForUser = userId;
    currentRole = "staff";
    updateAuthControls(true);
    try {
      const roles = await roleApi.getRole(userId);
      if (!Array.isArray(roles) || roles.length !== 1 || !["admin", "staff"].includes(roles[0].role)) {
        throw new Error("계정 역할을 확인할 수 없습니다. 관리자에게 계정 권한을 요청해 주세요.");
      }
      currentRole = roles[0].role;
      sessionLabel.textContent = `${session.user.email || "계정"} · ${currentRole === "admin" ? "관리자" : "직원"} · 자동 갱신`;
      updateAuthControls(true);
      const tasks = [
        loadCatalog(),
        loadProjects(),
        loadControllerModels(),
        loadInventoryItems(),
      ];
      if (isAdmin()) tasks.push(loadRoleUsers());
      const results = await Promise.all(tasks);
      if (results.every(Boolean)) loadedDataForUser = userId;
    } catch (error) {
      setDbStatus("계정 데이터를 불러오지 못했습니다", "error");
      databaseHelp.textContent = error.message;
    } finally {
      loadingRoleForUser = null;
      updateAuthControls(true);
    }
    return;
  }

  updateAuthControls(true);
}

function initializeDatabase() {
  appContent.hidden = true;
  accessScreen.hidden = false;
  if (!isSupabaseConfigured()) {
    const configPresent = typeof SUPABASE_CONFIG.supabaseUrl === "string"
      && typeof SUPABASE_CONFIG.supabaseAnonKey === "string"
      && SUPABASE_CONFIG.supabaseAnonKey.trim().length > 0;
    setDbStatus(configPresent ? "Supabase 인증 모듈을 사용할 수 없습니다" : "Supabase 설정 필요", "error");
    databaseHelp.textContent = configPresent
      ? "Supabase Auth SDK가 로드되지 않았습니다. 네트워크 연결을 확인하고 페이지를 새로고침하세요."
      : "supabase-config.js에 프로젝트 URL과 공개 anon key를 설정한 뒤 페이지를 다시 배포하세요.";
    updateAuthControls(false);
    renderMaterialFilters();
    renderMaterialSelection();
    return;
  }

  setDbStatus("Supabase 연결 준비됨", "neutral");
  databaseHelp.textContent = "Supabase 대시보드에서 생성한 계정으로 로그인하세요.";
  updateAuthControls(false);
  window.AppAuth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => {
      void applyAuthSession(session);
    }, 0);
  });
  window.AppAuth.getSession()
    .then(applyAuthSession)
    .catch((error) => {
      setDbStatus("로그인 상태를 확인하지 못했습니다", "error");
      databaseHelp.textContent = error.message;
    });
}

widthInput.addEventListener("input", updateCalculator);
heightInput.addEventListener("input", updateCalculator);
panelOptions.forEach((option) => option.addEventListener("change", () => {
  syncPanelSelection();
  updateCalculator();
}));
document.querySelector("#mixed-square-position").addEventListener("change", updateCalculator);
["#show-data-routing", "#show-power-routing"].forEach((selector) => {
  document.querySelector(selector).addEventListener("change", () => {
    renderConnectionDiagrams();
    if (currentCalculation) {
      updateCheckerboard(
        currentCalculation.columns,
        currentCalculation.rows,
        currentCalculation.panelWidth / currentCalculation.panelHeight,
      );
    }
  });
});
document.querySelector("#checkerboard-zoom-in").addEventListener("click", () => {
  setCheckerboardZoom(checkerboardZoom + 0.25);
});
document.querySelector("#checkerboard-zoom-out").addEventListener("click", () => {
  setCheckerboardZoom(checkerboardZoom - 0.25);
});
document.querySelector("#checkerboard-reset").addEventListener("click", resetCheckerboardView);
document.querySelector(".checkerboard-frame").addEventListener("wheel", (event) => {
  event.preventDefault();
  setCheckerboardZoom(checkerboardZoom + (event.deltaY < 0 ? 0.25 : -0.25));
}, { passive: false });
checkerboard.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  checkerboardDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    panX: checkerboardPan.x,
    panY: checkerboardPan.y,
  };
  checkerboard.setPointerCapture(event.pointerId);
  checkerboard.classList.add("dragging");
});
checkerboard.addEventListener("pointermove", (event) => {
  if (!checkerboardDrag || checkerboardDrag.pointerId !== event.pointerId) return;
  checkerboardPan = {
    x: checkerboardDrag.panX + event.clientX - checkerboardDrag.startX,
    y: checkerboardDrag.panY + event.clientY - checkerboardDrag.startY,
  };
  applyCheckerboardView();
});
const stopCheckerboardDrag = (event) => {
  if (!checkerboardDrag || checkerboardDrag.pointerId !== event.pointerId) return;
  checkerboardDrag = null;
  checkerboard.classList.remove("dragging");
};
checkerboard.addEventListener("pointerup", stopCheckerboardDrag);
checkerboard.addEventListener("pointercancel", stopCheckerboardDrag);
document.querySelectorAll(".advanced-tools-card input, .advanced-tools-card select").forEach((input) => {
  input.addEventListener("input", () => {
    renderAdvancedCalculations();
    renderPackingList();
  });
  input.addEventListener("change", () => {
    if (input.id === "controller-model-select") selectedControllerModelId = input.value;
    renderAdvancedCalculations();
    renderPackingList();
    if (currentCalculation) {
      updateCheckerboard(
        currentCalculation.columns,
        currentCalculation.rows,
        currentCalculation.panelType === "standard" ? 0.5 : 1,
      );
    }
  });
});
document.querySelector("#controller-model-form").addEventListener("submit", saveControllerModel);
document.querySelector("#inventory-item-form").addEventListener("submit", saveInventoryItem);
document.querySelectorAll("[data-equipment-action]").forEach((button) => {
  button.addEventListener("click", () => recordEquipmentMovement(button.dataset.equipmentAction));
});
document.querySelector("#export-csv-button").addEventListener("click", exportProjectCsv);
document.querySelector("#download-layout-button").addEventListener("click", downloadLayoutImage);
document.querySelector("#close-print-preview").addEventListener("click", () => {
  document.querySelector("#print-preview-dialog").close();
});
document.querySelector("#cancel-print-preview").addEventListener("click", () => {
  document.querySelector("#print-preview-dialog").close();
});
document.querySelector("#confirm-print-button").addEventListener("click", () => {
  document.querySelector("#print-preview-dialog").close();
  window.setTimeout(() => window.print(), 100);
});
document.querySelector("#print-preview-dialog").addEventListener("click", (event) => {
  const dialog = document.querySelector("#print-preview-dialog");
  if (event.target === dialog) dialog.close();
});
document.querySelectorAll("#project-name, #venue, #event-date, #contact-name").forEach((input) => {
  input.addEventListener("input", updateProjectDetails);
  input.addEventListener("change", updateProjectDetails);
});
loginForm.addEventListener("submit", handleLogin);
logoutButton.addEventListener("click", handleLogout);
catalogForm.addEventListener("submit", handleCatalogSubmit);
catalogCancelButton.addEventListener("click", resetCatalogForm);
addMaterialButton.addEventListener("click", addSelectedMaterial);
document.querySelector("#catalog-unit").addEventListener("change", (event) => {
  catalogQuantityType.value = window.ProjectData.inferQuantityType(event.currentTarget.value);
});
document.querySelector("#new-project-button").addEventListener("click", startNewProject);
document.querySelector("#open-project-browser-button").addEventListener("click", openProjectBrowser);
document.querySelector("#save-project-button").addEventListener("click", () => saveProject());
reloadLatestButton.addEventListener("click", reloadLatestProject);
deletedProjectsButton.addEventListener("click", async () => {
  showingDeletedProjects = !showingDeletedProjects;
  await loadProjects();
});
exportBackupButton.addEventListener("click", async () => {
  try {
    await exportBackup();
  } catch (error) {
    setDbStatus("백업을 준비하지 못했습니다", "error");
    databaseHelp.textContent = error.message;
  }
});
importBackupButton.addEventListener("click", () => backupFileInput.click());
backupFileInput.addEventListener("change", handleBackupFileChange);
document.querySelector("#close-project-dialog").addEventListener("click", () => projectDialog.close());
projectDialog.addEventListener("click", (event) => {
  if (event.target === projectDialog) projectDialog.close();
});
document.querySelector("#close-project-history").addEventListener("click", () => projectHistoryDialog.close());
projectHistoryDialog.addEventListener("click", (event) => {
  if (event.target === projectHistoryDialog) projectHistoryDialog.close();
});
let projectSearchTimer = null;
function refreshProjectSearch() {
  window.clearTimeout(projectSearchTimer);
  projectSearchTimer = window.setTimeout(() => {
    savedProjects = [];
    deletedProjects = [];
    void loadProjects();
  }, 250);
}
projectSearchInput.addEventListener("input", refreshProjectSearch);
projectDateFilter.addEventListener("change", refreshProjectSearch);
projectContactFilter.addEventListener("input", refreshProjectSearch);
loadMoreProjectsButton.addEventListener("click", () => loadProjects({ append: true }));
catalogSelect.addEventListener("change", updateMaterialQuantityInput);
materialSearchInput.addEventListener("input", () => {
  renderMaterialSelection();
  renderCatalogMaterials();
});
materialCategoryFilter.addEventListener("change", () => {
  renderMaterialSelection();
  renderCatalogMaterials();
});
window.addEventListener("app:session-expired", (event) => {
  if (handlingExpiredSession) return;
  handlingExpiredSession = true;
  void (async () => {
    let logoutMessage = "세션이 만료되었습니다. 다시 로그인해 주세요.";
    try {
      await window.AppAuth.signOut();
    } catch (error) {
      logoutMessage = `세션이 만료되어 이 기기의 로그인 정보를 지웠습니다. ${error.message}`;
      try {
        window.AppAuth.clearLocalSession();
      } catch (storageError) {
        logoutMessage += ` ${storageError.message}`;
      }
    } finally {
      clearAuthenticatedState("세션 만료");
      databaseHelp.textContent = event.detail?.message || logoutMessage;
      handlingExpiredSession = false;
    }
  })();
});
document.querySelector("#print-button").addEventListener("click", openPrintPreview);

updateProjectDetails();
initializeDatabase();
renderSelectedMaterials();
updateCalculator();
syncPanelSelection();
