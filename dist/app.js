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
const loginForm = document.querySelector("#login-form");
const logoutButton = document.querySelector("#logout-button");
const dbStatus = document.querySelector("#db-status");
const databaseHelp = document.querySelector("#database-help");
const accessScreen = document.querySelector("#access-screen");
const appContent = document.querySelector("#app-content");
const sessionLabel = document.querySelector("#session-label");
const projectDialog = document.querySelector("#project-dialog");
const projectStatus = document.querySelector("#project-status");
const activeProjectLabel = document.querySelector("#active-project-label");
const reloadLatestButton = document.querySelector("#reload-latest-project");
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
let selectedMaterials = [];
let editingMaterialId = null;
let savedProjects = [];
let deletedProjects = [];
let activeProjectId = null;
let activeProjectVersion = null;
let showingDeletedProjects = false;
let conflictProjectId = null;
let loadingRoleForUser = null;
let loadedDataForUser = null;
let handlingExpiredSession = false;
let supabaseRequest = async () => {
  throw new Error("Supabase 연결 모듈을 불러오지 못했습니다.");
};

if (window.AppApi) {
  supabaseRequest = window.AppApi.request;
}

function formatNumber(value) {
  return value.toLocaleString("ko-KR");
}

function formatMeters(value) {
  return `${Number(value.toFixed(2))}m`;
}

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

function updateCheckerboard(columns, rows, panelAspectRatio) {
  const maxWidth = 560;
  const maxHeight = 260;
  const cellHeight = Math.max(1, Math.min(maxWidth / (columns * panelAspectRatio), maxHeight / rows));
  const cellWidth = cellHeight * panelAspectRatio;
  const width = Math.max(1, Math.round(columns * cellWidth));
  const height = Math.max(1, Math.round(rows * cellHeight));
  const pixelRatio = window.devicePixelRatio || 1;

  checkerboard.width = Math.round(width * pixelRatio);
  checkerboard.height = Math.round(height * pixelRatio);
  checkerboard.style.width = `${width}px`;
  checkerboardContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  checkerboardContext.clearRect(0, 0, width, height);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      checkerboardContext.fillStyle = (row + column) % 2 === 0 ? "#e5eaff" : "#526fe7";
      checkerboardContext.fillRect(
        column * cellWidth,
        row * cellHeight,
        Math.ceil(cellWidth),
        Math.ceil(cellHeight),
      );
    }
  }

  checkerboardContext.strokeStyle = "rgba(255, 255, 255, 0.82)";
  checkerboardContext.lineWidth = Math.max(1, Math.min(1.5, cellHeight * 0.035));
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
  currentCalculation = null;
  renderPackingList();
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
  const selectedDate = projectDateFilter.value;
  const selectedContact = projectContactFilter.value;
  const projects = showingDeletedProjects ? deletedProjects : savedProjects;
  const dates = [...new Set(projects.map((project) => project.event_date).filter(Boolean))].sort();
  const contacts = [...new Set(projects.map((project) => project.contact_name?.trim()).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "ko"));

  projectDateFilter.replaceChildren(makeOption("전체 날짜", ""));
  dates.forEach((date) => projectDateFilter.append(makeOption(date, date)));
  if (dates.includes(selectedDate)) projectDateFilter.value = selectedDate;

  projectContactFilter.replaceChildren(makeOption("전체 담당자", ""));
  contacts.forEach((contact) => projectContactFilter.append(makeOption(contact, contact)));
  if (contacts.includes(selectedContact)) projectContactFilter.value = selectedContact;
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
  const query = projectSearchInput.value.trim().toLocaleLowerCase("ko");
  const date = projectDateFilter.value;
  const contact = projectContactFilter.value;
  const source = showingDeletedProjects ? deletedProjects : savedProjects;
  const projects = source.filter((project) => {
    const searchable = [project.name, project.venue, project.contact_name]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("ko");
    return (!query || searchable.includes(query))
      && (!date || project.event_date === date)
      && (!contact || project.contact_name === contact);
  });

  deletedProjectsButton.textContent = showingDeletedProjects
    ? "진행 중인 프로젝트 보기"
    : "삭제된 프로젝트 보기";
  projectListMode.textContent = showingDeletedProjects ? "삭제된 프로젝트" : "진행 중인 프로젝트";
  projectBrowserList.replaceChildren();
  document.querySelector("#project-results-count").textContent = `${formatNumber(projects.length)} / ${formatNumber(source.length)}개 프로젝트`;
  if (projects.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-note project-empty";
    empty.textContent = source.length ? "검색 조건에 맞는 프로젝트가 없습니다." : "저장된 프로젝트가 없습니다.";
    projectBrowserList.append(empty);
    return;
  }

  projects.forEach((project) => {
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
    configuration.textContent = `${formatMeters(Number(project.wall_width))} × ${formatMeters(Number(project.wall_height))} · ${project.panel_type === "square" ? "500 × 500mm" : "500 × 1000mm"}`;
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
    card.append(detail, actions);
    projectBrowserList.append(card);
  });
}

function openProjectBrowser() {
  showingDeletedProjects = false;
  renderProjectFilters();
  renderProjectList();
  projectDialog.showModal();
}

function setProjectForm(project) {
  document.querySelector("#project-name").value = project.name ?? "";
  document.querySelector("#venue").value = project.venue ?? "";
  document.querySelector("#event-date").value = project.event_date ?? "";
  document.querySelector("#contact-name").value = project.contact_name ?? "";
  widthInput.value = String(project.wall_width);
  heightInput.value = String(project.wall_height);
  const panelType = project.panel_type === "square" ? "square" : "standard";
  panelOptions.forEach((option) => {
    option.checked = option.value === panelType;
    option.closest(".panel-option").classList.toggle("selected", option.checked);
  });

  selectedMaterials = (Array.isArray(project.materials) ? project.materials : [])
    .filter((item) => item && typeof item.name === "string" && Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0)
    .map((item) => ({
      material: {
        id: item.id ?? null,
        name: item.name,
        category: item.category || "기타",
        unit: item.unit || "개",
        notes: item.notes || null,
      },
      quantity: Number(item.quantity),
    }));

  updateProjectDetails();
  renderSelectedMaterials();
  updateCalculator();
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

  return {
    name,
    venue: document.querySelector("#venue").value.trim() || null,
    event_date: document.querySelector("#event-date").value || null,
    contact_name: document.querySelector("#contact-name").value.trim() || null,
    wall_width: currentCalculation.wallWidth,
    wall_height: currentCalculation.wallHeight,
    panel_type: currentCalculation.panelType,
    materials: selectedMaterials.map(({ material, quantity }) => ({
      id: material.id,
      name: material.name,
      category: material.category,
      unit: material.unit,
      notes: material.notes,
      quantity,
    })),
  };
}

async function loadProjects() {
  setProjectStatus("프로젝트 목록 불러오는 중", "loading");
  try {
    const records = await supabaseRequest(
      "/rest/v1/projects?select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by&deleted_at=is.null&order=updated_at.desc",
    );
    if (!Array.isArray(records)) {
      throw new Error("DB에서 프로젝트 목록 형식이 올바르지 않습니다.");
    }
    savedProjects = records;
    deletedProjects = [];
    renderProjectFilters();
    renderProjectList();
    setProjectStatus(`${formatNumber(savedProjects.length)}개 프로젝트 · 팀 공유`, "success");
    return true;
  } catch (error) {
    setProjectStatus("프로젝트 목록을 불러오지 못했습니다", "error");
    setDbStatus(error.message, "error");
    return false;
  }
}

async function loadDeletedProjects() {
  if (!isAdmin()) return;
  setProjectStatus("삭제된 프로젝트 불러오는 중", "loading");
  const records = await supabaseRequest(
    "/rest/v1/projects?select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by&deleted_at=not.is.null&order=deleted_at.desc",
  );
  if (!Array.isArray(records)) {
    throw new Error("삭제된 프로젝트 목록 형식이 올바르지 않습니다.");
  }
  deletedProjects = records;
  setProjectStatus(`${formatNumber(deletedProjects.length)}개 삭제 프로젝트 · 관리자 복구 가능`, "success");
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
    }
    : getProjectPayload();
  if (!payload) return;

  if (duplicateFrom) {
    payload.name = `${duplicateFrom.name} (복사본)`.slice(0, 80);
  }

  const saveButton = document.querySelector("#save-project-button");
  saveButton.disabled = true;
  setProjectStatus(duplicateFrom ? "프로젝트 복사 중" : "프로젝트 저장 중", "loading");

  try {
    const path = shouldUpdate
      ? `/rest/v1/projects?id=eq.${encodeURIComponent(activeProjectId)}&version=eq.${encodeURIComponent(activeProjectVersion)}&deleted_at=is.null&select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by`
      : "/rest/v1/projects?select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by";
    const saved = await supabaseRequest(path, {
      method: shouldUpdate ? "PATCH" : "POST",
      body: payload,
    });
    if (shouldUpdate && Array.isArray(saved) && saved.length === 0) {
      const conflict = new Error("다른 사용자가 이 프로젝트를 먼저 수정했습니다. 최신 버전을 확인하세요.");
      conflict.code = "PROJECT_CONFLICT";
      throw conflict;
    }
    if (!Array.isArray(saved) || saved.length !== 1) {
      throw new Error("저장된 프로젝트를 확인할 수 없습니다.");
    }

    const project = saved[0];
    if (shouldUpdate) {
      savedProjects = savedProjects.map((item) => item.id === project.id ? project : item);
    } else {
      savedProjects.push(project);
    }
    savedProjects.sort((left, right) => String(right.updated_at).localeCompare(String(left.updated_at)));
    if (duplicateFrom) {
      renderProjectFilters();
      renderProjectList();
      setProjectStatus(`“${project.name}” 프로젝트를 복사했습니다`, "success");
    } else {
      activeProjectId = project.id;
      setProjectForm(project);
      renderProjectFilters();
      renderProjectList();
      setProjectStatus("프로젝트를 저장했습니다", "success");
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
  updateProjectDetails();
  renderSelectedMaterials();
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
    const deleted = await supabaseRequest(
      `/rest/v1/projects?id=eq.${encodeURIComponent(project.id)}&version=eq.${encodeURIComponent(project.version)}&deleted_at=is.null&select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by`,
      { method: "PATCH", body: { deleted_at: new Date().toISOString(), deleted_by: currentUser.id } },
    );
    if (!Array.isArray(deleted) || deleted.length !== 1) {
      throw new Error("프로젝트가 이미 변경되었거나 삭제되었습니다. 목록을 새로고침해 주세요.");
    }
    savedProjects = savedProjects.filter((item) => item.id !== project.id);
    deletedProjects.unshift(deleted[0]);
    if (activeProjectId === project.id) {
      startNewProject();
    }
    renderProjectFilters();
    renderProjectList();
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
    const restored = await supabaseRequest(
      `/rest/v1/projects?id=eq.${encodeURIComponent(project.id)}&version=eq.${encodeURIComponent(project.version)}&deleted_at=not.is.null&select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by`,
      { method: "PATCH", body: { deleted_at: null, deleted_by: null } },
    );
    if (!Array.isArray(restored) || restored.length !== 1) {
      throw new Error("프로젝트를 복구하지 못했습니다. 목록을 새로고침해 주세요.");
    }
    deletedProjects = deletedProjects.filter((item) => item.id !== project.id);
    savedProjects.unshift(restored[0]);
    savedProjects.sort((left, right) => String(right.updated_at).localeCompare(String(left.updated_at)));
    renderProjectFilters();
    renderProjectList();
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
    const records = await supabaseRequest(
      `/rest/v1/projects?select=id,name,venue,event_date,contact_name,wall_width,wall_height,panel_type,materials,created_at,updated_at,version,deleted_at,deleted_by&id=eq.${encodeURIComponent(conflictProjectId)}&deleted_at=is.null`,
    );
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
  const panelWidth = 0.5;
  const panelHeight = panelType === "standard" ? 1 : 0.5;
  const panelPixelWidth = 128;
  const panelPixelHeight = panelType === "standard" ? 256 : 128;
  const columnsExact = wallWidth / panelWidth;
  const rowsExact = wallHeight / panelHeight;
  const columns = Math.ceil(columnsExact - Number.EPSILON * Math.max(1, columnsExact) * 4);
  const rows = Math.ceil(rowsExact - Number.EPSILON * Math.max(1, rowsExact) * 4);
  const panelCount = columns * rows;
  const boxCount = Math.ceil(panelCount / BOX_CAPACITY);
  const installedWidth = columns * panelWidth;
  const installedHeight = rows * panelHeight;
  const resolutionWidth = columns * panelPixelWidth;
  const resolutionHeight = rows * panelPixelHeight;
  const jumperCount = rows * Math.max(0, columns - 1);
  const panelSize = panelType === "standard" ? "500 × 1000mm" : "500 × 500mm";

  currentCalculation = {
    wallWidth,
    wallHeight,
    columns,
    rows,
    panelCount,
    boxCount,
    installedWidth,
    installedHeight,
    resolutionWidth,
    resolutionHeight,
    pixelCount: resolutionWidth * resolutionHeight,
    jumperCount,
    panelSize,
    panelType,
  };

  document.querySelector("#panel-count").textContent = formatNumber(panelCount);
  document.querySelector("#box-count").textContent = formatNumber(boxCount);
  document.querySelector("#panel-layout").textContent = `가로 ${formatNumber(columns)}장 × 세로 ${formatNumber(rows)}장`;
  document.querySelector("#coverage-size").textContent = `${formatMeters(installedWidth)} × ${formatMeters(installedHeight)}`;
  document.querySelector("#screen-resolution").textContent = `${formatNumber(resolutionWidth)} × ${formatNumber(resolutionHeight)}`;
  document.querySelector("#pixel-count").textContent = formatNumber(currentCalculation.pixelCount);
  document.querySelector("#jumper-count").textContent = `${formatNumber(jumperCount)}개씩`;
  document.querySelector("#board-dimensions").textContent = `${formatNumber(columns)}열 × ${formatNumber(rows)}행`;

  document.querySelector("#print-wall-size").textContent = `${formatMeters(wallWidth)} × ${formatMeters(wallHeight)}`;
  document.querySelector("#print-coverage-size").textContent = `실제 설치 ${formatMeters(installedWidth)} × ${formatMeters(installedHeight)}`;
  document.querySelector("#print-cabinet-layout").textContent = panelSize;
  document.querySelector("#print-cabinet-count").textContent = `${formatNumber(columns)}열 × ${formatNumber(rows)}행 · ${formatNumber(panelCount)}장`;
  document.querySelector("#print-resolution").textContent = `${formatNumber(resolutionWidth)} × ${formatNumber(resolutionHeight)} px`;
  document.querySelector("#print-pixel-count").textContent = formatNumber(currentCalculation.pixelCount);
  document.querySelector("#print-box-count").textContent = `${formatNumber(boxCount)}박스 · 박스당 ${BOX_CAPACITY}장`;

  updateCheckerboard(columns, rows, panelWidth / panelHeight);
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
    items.push(
      {
        category: "자동 산정",
        name: "이더콘 케이블 (단선)",
        specification: "패널 간 데이터 점퍼 · 입력선 별도",
        quantity: currentCalculation.jumperCount,
        unit: "개",
      },
      {
        category: "자동 산정",
        name: "파워콘 케이블 (단선)",
        specification: "패널 간 전원 점퍼 · 인입선 별도",
        quantity: currentCalculation.jumperCount,
        unit: "개",
      },
    );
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
  catalogSelect.disabled = accessToken === null || filteredMaterials.length === 0;
  addMaterialButton.disabled = catalogSelect.disabled;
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
    const deleted = await supabaseRequest(
      `/rest/v1/materials?id=eq.${encodeURIComponent(material.id)}&select=id`,
      { method: "DELETE" },
    );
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
    return;
  }

  selectedMaterials.forEach(({ material, quantity }, index) => {
    const item = document.createElement("div");
    item.className = "selected-material";
    const description = document.createElement("span");
    description.textContent = `${material.name} · ${formatNumber(quantity)} ${material.unit}`;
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
}

function updateAuthControls(isAuthenticated) {
  document.querySelector("#login-email").disabled = isAuthenticated || !isSupabaseConfigured();
  document.querySelector("#login-password").disabled = isAuthenticated || !isSupabaseConfigured();
  document.querySelector("#login-button").disabled = isAuthenticated || !isSupabaseConfigured();
  logoutButton.hidden = !isAuthenticated;
  catalogSubmitButton.disabled = !isAuthenticated || !isAdmin();
  document.querySelector("#catalog-name").disabled = !isAdmin();
  document.querySelector("#catalog-category").disabled = !isAdmin();
  document.querySelector("#catalog-unit").disabled = !isAdmin();
  document.querySelector("#catalog-notes").disabled = !isAdmin();
  catalogCancelButton.disabled = !isAdmin();
  renderMaterialSelection();
  renderCatalogMaterials();
  updateProjectControls();
}

async function loadCatalog() {
  setDbStatus("DB 자재 불러오는 중", "loading");
  try {
    const records = await supabaseRequest(
      "/rest/v1/materials?select=id,name,category,unit,notes,created_at&order=category.asc,name.asc",
    );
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
    notes: document.querySelector("#catalog-notes").value.trim() || null,
  };

  try {
    const path = isEditing
      ? `/rest/v1/materials?id=eq.${encodeURIComponent(materialId)}&select=id,name,category,unit,notes,created_at`
      : "/rest/v1/materials?select=id,name,category,unit,notes,created_at";
    const saved = await supabaseRequest(path, {
      method: isEditing ? "PATCH" : "POST",
      body: material,
    });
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
  const users = await supabaseRequest(
    "/rest/v1/user_roles?select=user_id,email,role&order=email.asc",
  );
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
    const updated = await supabaseRequest(
      `/rest/v1/user_roles?user_id=eq.${encodeURIComponent(user.user_id)}&select=user_id,email,role`,
      { method: "PATCH", body: { role } },
    );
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
  const backup = await supabaseRequest("/rest/v1/rpc/export_backup", {
    method: "POST",
    body: {},
  });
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
  setDbStatus("프로젝트와 자재 JSON 백업을 다운로드했습니다", "success");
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
    `프로젝트 ${formatNumber(backup.projects.length)}개와 자재 ${formatNumber(backup.materials.length)}개를 복원할까요?\n같은 ID의 데이터는 덮어쓰며, DB 제약 조건 위반 시 전체 복원이 취소됩니다.`,
  )) {
    return;
  }

  setDbStatus("백업 복원 중", "loading");
  const result = await supabaseRequest("/rest/v1/rpc/restore_backup", {
    method: "POST",
    body: { p_backup: backup },
  });
  const restoreResult = Array.isArray(result) ? result[0] : result;
  if (!restoreResult || typeof restoreResult !== "object") {
    throw new Error("복원 결과를 확인할 수 없습니다.");
  }
  const [catalogLoaded, projectsLoaded] = await Promise.all([loadCatalog(), loadProjects()]);
  if (!catalogLoaded || !projectsLoaded) {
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
    `복원 완료 · 프로젝트 ${formatNumber(restoreResult.projects ?? backup.projects.length)}개, 자재 ${formatNumber(restoreResult.materials ?? backup.materials.length)}개`,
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
  if (!material) {
    setDbStatus("준비서에 추가할 자재를 선택하세요", "error");
    return;
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    materialQuantityInput.setCustomValidity("0보다 큰 수량을 입력해 주세요.");
    materialQuantityInput.reportValidity();
    materialQuantityInput.setCustomValidity("");
    return;
  }

  const existing = selectedMaterials.find((item) => item.material.id === material.id);
  if (existing) {
    existing.quantity += quantity;
  } else {
    selectedMaterials.push({ material, quantity });
  }
  renderSelectedMaterials();
  renderPackingList();
  materialQuantityInput.value = "1";
  setDbStatus(`${material.name} 자재를 준비서에 추가했습니다`, "success");
}

function clearAuthenticatedState(message = "로그아웃했습니다") {
  accessToken = null;
  currentUser = null;
  currentRole = null;
  loadingRoleForUser = null;
  loadedDataForUser = null;
  catalogMaterials = [];
  selectedMaterials = [];
  savedProjects = [];
  deletedProjects = [];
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
    savedProjects = [];
    deletedProjects = [];
    roleUserList.replaceChildren();
    selectedMaterials = [];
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
      const roles = await supabaseRequest(
        `/rest/v1/user_roles?select=role&user_id=eq.${encodeURIComponent(userId)}`,
      );
      if (!Array.isArray(roles) || roles.length !== 1 || !["admin", "staff"].includes(roles[0].role)) {
        throw new Error("계정 역할을 확인할 수 없습니다. 관리자에게 계정 권한을 요청해 주세요.");
      }
      currentRole = roles[0].role;
      sessionLabel.textContent = `${session.user.email || "계정"} · ${currentRole === "admin" ? "관리자" : "직원"} · 자동 갱신`;
      updateAuthControls(true);
      const tasks = [loadCatalog(), loadProjects()];
      if (isAdmin()) tasks.push(loadRoleUsers());
      const results = await Promise.all(tasks);
      if (results.every(Boolean)) loadedDataForUser = userId;
    } catch (error) {
      setDbStatus("계정 권한을 불러오지 못했습니다", "error");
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
panelOptions.forEach((option) => option.addEventListener("change", updateCalculator));
document.querySelectorAll("#project-name, #venue, #event-date, #contact-name").forEach((input) => {
  input.addEventListener("input", updateProjectDetails);
  input.addEventListener("change", updateProjectDetails);
});
loginForm.addEventListener("submit", handleLogin);
logoutButton.addEventListener("click", handleLogout);
catalogForm.addEventListener("submit", handleCatalogSubmit);
catalogCancelButton.addEventListener("click", resetCatalogForm);
addMaterialButton.addEventListener("click", addSelectedMaterial);
document.querySelector("#new-project-button").addEventListener("click", startNewProject);
document.querySelector("#open-project-browser-button").addEventListener("click", openProjectBrowser);
document.querySelector("#save-project-button").addEventListener("click", () => saveProject());
reloadLatestButton.addEventListener("click", reloadLatestProject);
deletedProjectsButton.addEventListener("click", async () => {
  showingDeletedProjects = !showingDeletedProjects;
  if (showingDeletedProjects) {
    try {
      await loadDeletedProjects();
    } catch (error) {
      showingDeletedProjects = false;
      setProjectStatus("삭제된 프로젝트를 불러오지 못했습니다", "error");
      setDbStatus(error.message, "error");
    }
  }
  renderProjectFilters();
  renderProjectList();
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
projectSearchInput.addEventListener("input", renderProjectList);
projectDateFilter.addEventListener("change", renderProjectList);
projectContactFilter.addEventListener("change", renderProjectList);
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
document.querySelector("#print-button").addEventListener("click", () => {
  if (!currentCalculation) {
    widthInput.reportValidity();
    heightInput.reportValidity();
    return;
  }
  window.print();
});

updateProjectDetails();
initializeDatabase();
renderSelectedMaterials();
updateCalculator();
