(function () {
  function calculateWall({ wallWidth, wallHeight, panelType, squarePosition = "bottom" }) {
    if (!Number.isFinite(wallWidth)
      || !Number.isFinite(wallHeight)
      || wallWidth < 0.1
      || wallHeight < 0.1
      || wallWidth > 100
      || wallHeight > 100
      || !["standard", "square", "mixed"].includes(panelType)
      || !["top", "bottom"].includes(squarePosition)) {
      return null;
    }

    const panelWidth = 0.5;
    const panelPixelWidth = 128;
    const columnsExact = wallWidth / panelWidth;
    const columns = Math.ceil(columnsExact - Number.EPSILON * Math.max(1, columnsExact) * 4);
    let rows;
    let panelCount;
    let standardPanelCount;
    let squarePanelCount;
    let panelHeight;
    let panelPixelHeight;
    let resolutionHeight;
    let installedHeight;
    let panelSize;

    if (panelType === "mixed") {
      const standardRows = Math.floor(wallHeight - Number.EPSILON);
      const remainingHeight = Math.max(0, wallHeight - standardRows);
      const squareRows = remainingHeight > 0
        ? Math.ceil(remainingHeight / 0.5 - Number.EPSILON)
        : 0;
      standardPanelCount = columns * standardRows;
      squarePanelCount = columns * squareRows;
      panelCount = standardPanelCount + squarePanelCount;
      rows = standardRows * 2 + squareRows;
      panelHeight = 0.5;
      panelPixelHeight = 128;
      resolutionHeight = standardRows * 256 + squareRows * 128;
      installedHeight = standardRows + squareRows * 0.5;
      panelSize = "500 × 1000mm + 500 × 500mm";
    } else {
      panelHeight = panelType === "standard" ? 1 : 0.5;
      panelPixelHeight = panelType === "standard" ? 256 : 128;
      const rowsExact = wallHeight / panelHeight;
      rows = Math.ceil(rowsExact - Number.EPSILON * Math.max(1, rowsExact) * 4);
      panelCount = columns * rows;
      standardPanelCount = panelType === "standard" ? panelCount : 0;
      squarePanelCount = panelType === "square" ? panelCount : 0;
      resolutionHeight = rows * panelPixelHeight;
      installedHeight = rows * panelHeight;
      panelSize = panelType === "standard" ? "500 × 1000mm" : "500 × 500mm";
    }

    const standardBoxCount = Math.ceil((standardPanelCount || 0) / 10);
    const squareBoxCount = Math.ceil((squarePanelCount || 0) / 10);
    return {
      panelWidth,
      panelHeight,
      panelPixelWidth,
      panelPixelHeight,
      columns,
      rows,
      panelCount,
      boxCount: panelType === "mixed"
        ? standardBoxCount + squareBoxCount
        : Math.ceil(panelCount / 10),
      standardBoxCount,
      squareBoxCount,
      installedWidth: columns * panelWidth,
      installedHeight,
      resolutionWidth: columns * panelPixelWidth,
      resolutionHeight,
      pixelCount: columns * panelPixelWidth * resolutionHeight,
      jumperCount: rows * Math.max(0, columns - 1),
      panelSize,
      panelType,
      standardPanelCount,
      squarePanelCount,
      standardRows: panelType === "mixed" ? Math.floor(wallHeight - Number.EPSILON) : null,
      squareRows: panelType === "mixed"
        ? Math.max(0, rows - Math.floor(wallHeight - Number.EPSILON) * 2)
        : null,
      squarePosition: panelType === "mixed" ? squarePosition : null,
    };
  }

  window.LedCalculator = { calculateWall };
})();
