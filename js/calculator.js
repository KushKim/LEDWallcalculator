(function () {
  function calculateWall({ wallWidth, wallHeight, panelType }) {
    if (!Number.isFinite(wallWidth)
      || !Number.isFinite(wallHeight)
      || wallWidth < 0.1
      || wallHeight < 0.1
      || wallWidth > 100
      || wallHeight > 100
      || !["standard", "square"].includes(panelType)) {
      return null;
    }

    const panelWidth = 0.5;
    const panelHeight = panelType === "standard" ? 1 : 0.5;
    const panelPixelWidth = 128;
    const panelPixelHeight = panelType === "standard" ? 256 : 128;
    const columnsExact = wallWidth / panelWidth;
    const rowsExact = wallHeight / panelHeight;
    const columns = Math.ceil(columnsExact - Number.EPSILON * Math.max(1, columnsExact) * 4);
    const rows = Math.ceil(rowsExact - Number.EPSILON * Math.max(1, rowsExact) * 4);
    const panelCount = columns * rows;
    const resolutionWidth = columns * panelPixelWidth;
    const resolutionHeight = rows * panelPixelHeight;

    return {
      panelWidth,
      panelHeight,
      panelPixelWidth,
      panelPixelHeight,
      columns,
      rows,
      panelCount,
      boxCount: Math.ceil(panelCount / 10),
      installedWidth: columns * panelWidth,
      installedHeight: rows * panelHeight,
      resolutionWidth,
      resolutionHeight,
      pixelCount: resolutionWidth * resolutionHeight,
      jumperCount: rows * Math.max(0, columns - 1),
      panelSize: panelType === "standard" ? "500 × 1000mm" : "500 × 500mm",
      panelType,
    };
  }

  window.LedCalculator = { calculateWall };
})();
