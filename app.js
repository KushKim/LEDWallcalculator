const widthInput = document.querySelector("#wall-width");
const heightInput = document.querySelector("#wall-height");
const panelCountOutput = document.querySelector("#panel-count");
const boxCountOutput = document.querySelector("#box-count");
const panelLayoutOutput = document.querySelector("#panel-layout");
const boxDetailOutput = document.querySelector("#box-detail");
const coverageOutput = document.querySelector("#coverage-size");
const screenResolutionOutput = document.querySelector("#screen-resolution");
const pixelCountOutput = document.querySelector("#pixel-count");
const resolutionDetailOutput = document.querySelector("#resolution-detail");
const boardDimensionsOutput = document.querySelector("#board-dimensions");
const checkerboard = document.querySelector("#checkerboard");
const inputError = document.querySelector("#input-error");
const context = checkerboard.getContext("2d");
const panelOptions = document.querySelectorAll('input[name="panel-size"]');

const BOX_CAPACITY = 10;
const MAX_DIMENSION = 100;

function formatMeters(value) {
  return `${Number(value.toFixed(2))}m`;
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
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      context.fillStyle = (row + column) % 2 === 0 ? "#e5eaff" : "#526fe7";
      context.fillRect(
        column * cellWidth,
        row * cellHeight,
        Math.ceil(cellWidth),
        Math.ceil(cellHeight),
      );
    }
  }

  context.strokeStyle = "rgba(255, 255, 255, 0.82)";
  context.lineWidth = Math.max(1, Math.min(1.5, cellHeight * 0.035));
  for (let column = 0; column <= columns; column += 1) {
    const x = Math.round(column * cellWidth) + 0.5;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let row = 0; row <= rows; row += 1) {
    const y = Math.round(row * cellHeight) + 0.5;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
}

function updateCalculator() {
  const width = Number(widthInput.value);
  const height = Number(heightInput.value);
  const isValidWidth = Number.isFinite(width) && width >= 0.1 && width <= MAX_DIMENSION;
  const isValidHeight = Number.isFinite(height) && height >= 0.1 && height <= MAX_DIMENSION;
  const valid = isValidWidth && isValidHeight;

  widthInput.setCustomValidity(isValidWidth ? "" : "0.1m에서 100m 사이로 입력해 주세요.");
  heightInput.setCustomValidity(isValidHeight ? "" : "0.1m에서 100m 사이로 입력해 주세요.");
  widthInput.setAttribute("aria-invalid", String(!isValidWidth));
  heightInput.setAttribute("aria-invalid", String(!isValidHeight));
  inputError.hidden = valid;
  if (!valid) {
    panelCountOutput.textContent = "—";
    boxCountOutput.textContent = "—";
    panelLayoutOutput.textContent = "유효한 크기를 입력해 주세요";
    boxDetailOutput.textContent = "유효한 크기를 입력해 주세요";
    coverageOutput.textContent = "—";
    screenResolutionOutput.textContent = "—";
    pixelCountOutput.textContent = "—";
    resolutionDetailOutput.textContent = "유효한 크기를 입력해 주세요";
    boardDimensionsOutput.textContent = "—";
    checkerboard.width = 0;
    checkerboard.height = 0;
    checkerboard.style.width = "0";
    return;
  }

  const panelType = document.querySelector('input[name="panel-size"]:checked').value;
  const panelWidth = 0.5;
  const panelHeight = panelType === "standard" ? 1 : 0.5;
  const panelPixelWidth = 128;
  const panelPixelHeight = panelType === "standard" ? 256 : 128;
  const columnsExact = width / panelWidth;
  const rowsExact = height / panelHeight;
  const columns = Math.ceil(columnsExact - Number.EPSILON * Math.max(1, columnsExact) * 4);
  const rows = Math.ceil(rowsExact - Number.EPSILON * Math.max(1, rowsExact) * 4);
  const panelCount = columns * rows;
  const boxCount = Math.ceil(panelCount / BOX_CAPACITY);
  const installedWidth = columns * panelWidth;
  const installedHeight = rows * panelHeight;
  const screenPixelWidth = columns * panelPixelWidth;
  const screenPixelHeight = rows * panelPixelHeight;
  const totalPixels = screenPixelWidth * screenPixelHeight;

  panelCountOutput.textContent = panelCount.toLocaleString("ko-KR");
  boxCountOutput.textContent = boxCount.toLocaleString("ko-KR");
  panelLayoutOutput.innerHTML = `가로 ${columns.toLocaleString("ko-KR")}장 <span>×</span> 세로 ${rows.toLocaleString("ko-KR")}장`;
  boxDetailOutput.innerHTML = `패널 ${panelCount.toLocaleString("ko-KR")}장 <span>÷</span> 박스당 ${BOX_CAPACITY}장`;
  coverageOutput.textContent = `${formatMeters(installedWidth)} × ${formatMeters(installedHeight)}`;
  screenResolutionOutput.textContent = `${screenPixelWidth.toLocaleString("ko-KR")} × ${screenPixelHeight.toLocaleString("ko-KR")}`;
  pixelCountOutput.textContent = totalPixels.toLocaleString("ko-KR");
  resolutionDetailOutput.textContent = `캐비닛 1장당 ${panelPixelWidth} × ${panelPixelHeight} px`;
  boardDimensionsOutput.textContent = `${columns.toLocaleString("ko-KR")}열 × ${rows.toLocaleString("ko-KR")}행`;
  checkerboard.setAttribute(
    "aria-label",
    `${columns}열 ${rows}행, 총 ${panelCount}장의 LED 패널 체커보드 미리보기`,
  );
  updateCheckerboard(columns, rows, panelWidth / panelHeight);
}

widthInput.addEventListener("input", updateCalculator);
heightInput.addEventListener("input", updateCalculator);
panelOptions.forEach((option) => {
  option.addEventListener("change", () => {
    panelOptions.forEach((item) => {
      item.closest(".panel-option").classList.toggle("selected", item.checked);
    });
    updateCalculator();
  });
});

updateCalculator();
