(function () {
  const PORT_COLORS = ["#4667e8", "#24a17b", "#e59334", "#9b5de5", "#e4566a", "#299ab5", "#718096", "#c34a91"];

  function calculatePower({
    panelCount,
    maxWattsPerPanel,
    averageWattsPerPanel,
    voltage,
    phase,
    powerFactor,
    circuitAmps,
    reservePercent,
  }) {
    const values = [panelCount, maxWattsPerPanel, averageWattsPerPanel, voltage, circuitAmps, reservePercent];
    if (!values.every(Number.isFinite)
      || !Number.isInteger(panelCount)
      || panelCount <= 0
      || maxWattsPerPanel <= 0
      || averageWattsPerPanel <= 0
      || voltage <= 0
      || circuitAmps <= 0
      || reservePercent < 0
      || reservePercent >= 100
      || averageWattsPerPanel > maxWattsPerPanel
      || !["single", "three"].includes(phase)) {
      return null;
    }
    if (phase === "three" && (!Number.isFinite(powerFactor) || powerFactor <= 0 || powerFactor > 1)) return null;

    const maxWatts = panelCount * maxWattsPerPanel;
    const averageWatts = panelCount * averageWattsPerPanel;
    if (!Number.isFinite(maxWatts) || !Number.isFinite(averageWatts)) return null;
    const currentFor = (watts) => phase === "single"
      ? watts / voltage
      : watts / (Math.sqrt(3) * voltage * powerFactor);
    const maxCurrent = currentFor(maxWatts);
    const averageCurrent = currentFor(averageWatts);
    const usableCircuitAmps = circuitAmps * (1 - reservePercent / 100);
    const circuitCount = Math.ceil(maxCurrent / usableCircuitAmps);
    if (![maxCurrent, averageCurrent, usableCircuitAmps, circuitCount].every(Number.isFinite)
      || !Number.isSafeInteger(circuitCount)
      || circuitCount < 1) return null;

    return {
      maxWatts,
      averageWatts,
      maxCurrent,
      averageCurrent,
      circuitCount,
      estimatedAmpsPerCircuit: maxCurrent / circuitCount,
      availableAmpsPerCircuit: usableCircuitAmps,
    };
  }

  function calculatePortAllocation({
    columns,
    rows,
    panelPixelWidth,
    panelPixelHeight,
    model,
    startPosition = "top-left",
    routing = "linear",
  }) {
    const dimensions = [columns, rows, panelPixelWidth, panelPixelHeight];
    if (!model || !dimensions.every((value) => Number.isInteger(value) && value > 0)) {
      return { valid: false, reason: "패널 수와 컨트롤러 모델을 확인해 주세요." };
    }
    const modelLimits = [
      model.port_count,
      model.port_max_pixels,
      model.port_max_width,
      model.port_max_height,
      model.total_pixels,
    ];
    if (!modelLimits.every((value) => Number.isInteger(value) && value > 0)) {
      return { valid: false, reason: "컨트롤러 포트 사양이 올바르지 않습니다." };
    }
    if (!["top-left", "top-right", "bottom-left", "bottom-right"].includes(startPosition)
      || !["linear", "zigzag"].includes(routing)) {
      return { valid: false, reason: "신호 시작 위치 또는 연결 방식이 올바르지 않습니다." };
    }
    const maxColumns = Math.min(
      Math.floor(model.port_max_width / panelPixelWidth),
      Math.floor(model.port_max_pixels / (panelPixelWidth * panelPixelHeight)),
    );
    const maxRows = Math.min(
      Math.floor(model.port_max_height / panelPixelHeight),
      Math.floor(model.port_max_pixels / (Math.max(1, maxColumns) * panelPixelWidth * panelPixelHeight)),
    );
    if (maxColumns < 1 || maxRows < 1 || model.port_count < 1) {
      return { valid: false, reason: "선택한 컨트롤러 포트가 패널 1장을 처리할 수 없습니다." };
    }

    const tiles = [];
    const bandRows = Math.min(rows, maxRows);
    for (let row = 0; row < rows; row += bandRows) {
      for (let column = 0; column < columns; column += maxColumns) {
        const tileColumns = Math.min(maxColumns, columns - column);
        const tileRows = Math.min(
          bandRows,
          rows - row,
          Math.floor(model.port_max_pixels / (tileColumns * panelPixelWidth * panelPixelHeight)),
          Math.floor(model.port_max_height / panelPixelHeight),
        );
        if (tileRows < 1) return { valid: false, reason: "포트의 픽셀 제한을 만족하는 배치를 만들 수 없습니다." };
        const pixels = tileColumns * panelPixelWidth * tileRows * panelPixelHeight;
        if (pixels > model.port_max_pixels) return { valid: false, reason: "포트당 최대 픽셀 수를 초과합니다." };
        tiles.push({
          column,
          row,
          columns: tileColumns,
          rows: tileRows,
          pixels,
        });
      }
    }

    const totalPixels = columns * rows * panelPixelWidth * panelPixelHeight;
    const [vertical, horizontal] = startPosition.split("-");
    const startRight = horizontal === "right";
    const startBottom = vertical === "bottom";
    const firstSignalIndex = (tile) => {
      let minimumIndex = Number.MAX_SAFE_INTEGER;
      for (let row = tile.row; row < tile.row + tile.rows; row += 1) {
        const line = startBottom ? rows - row - 1 : row;
        const rightToLeft = startRight !== (routing === "zigzag" && line % 2 === 1);
        for (let column = tile.column; column < tile.column + tile.columns; column += 1) {
          const step = rightToLeft ? columns - column - 1 : column;
          minimumIndex = Math.min(minimumIndex, line * columns + step);
        }
      }
      return minimumIndex;
    };
    tiles.sort((left, right) => firstSignalIndex(left) - firstSignalIndex(right));
    tiles.forEach((tile, index) => {
      tile.port = index + 1;
      tile.color = PORT_COLORS[index % PORT_COLORS.length];
    });
    if (totalPixels > model.total_pixels) {
      return { valid: false, reason: "LED 월 총 픽셀이 컨트롤러 처리 한도를 초과합니다.", totalPixels, tiles };
    }
    if (tiles.length > model.port_count) {
      return {
        valid: false,
        reason: `필요 포트 ${tiles.length}개 · 선택한 모델 포트 ${model.port_count}개`,
        totalPixels,
        tiles,
      };
    }
    return { valid: true, totalPixels, usedPorts: tiles.length, sparePorts: model.port_count - tiles.length, tiles };
  }

  function calculateWiring({ columns, rows, method, customCount = 0, sparePercent = 0 }) {
    if (!Number.isInteger(columns) || columns < 1 || !Number.isInteger(rows) || rows < 1) return null;
    if (!Number.isFinite(sparePercent) || sparePercent < 0 || sparePercent > 100) return null;
    let baseCount;
    if (method === "horizontal") baseCount = rows * Math.max(0, columns - 1);
    else if (method === "vertical") baseCount = columns * Math.max(0, rows - 1);
    else if (method === "zigzag") baseCount = columns * rows - 1;
    else if (method === "custom" && Number.isSafeInteger(customCount) && customCount >= 0) baseCount = customCount;
    else return null;
    const spareCount = Math.ceil(baseCount * sparePercent / 100);
    const totalCount = baseCount + spareCount;
    return Number.isSafeInteger(totalCount) ? { baseCount, spareCount, totalCount } : null;
  }

  window.AdvancedCalculators = { calculatePower, calculatePortAllocation, calculateWiring };
})();
