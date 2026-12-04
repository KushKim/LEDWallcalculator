(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const MAX_DIAGRAM_PANELS = 360;
  const CELL_WIDTH = 54;
  const CELL_HEIGHT = 48;
  const PANEL_WIDTH = 36;
  const PANEL_HEIGHT = 30;
  const MARGIN_X = 20;
  const MARGIN_Y = 28;

  function getSignalOrder(columns, rows, startPosition, routing) {
    const [vertical, horizontal] = startPosition.split("-");
    const startRight = horizontal === "right";
    const startBottom = vertical === "bottom";
    const order = [];

    for (let line = 0; line < rows; line += 1) {
      const row = startBottom ? rows - line - 1 : line;
      const rightToLeft = startRight !== (routing === "zigzag" && line % 2 === 1);
      for (let step = 0; step < columns; step += 1) {
        const column = rightToLeft ? columns - step - 1 : step;
        order.push({ column, row });
      }
    }
    return order;
  }

  function buildConnections({ columns, rows, method, startPosition = "top-left", routing = "linear" }) {
    if (!Number.isInteger(columns) || columns < 1
      || !Number.isInteger(rows) || rows < 1
      || !["horizontal", "vertical", "zigzag", "custom"].includes(method)
      || !["top-left", "top-right", "bottom-left", "bottom-right"].includes(startPosition)
      || !["linear", "zigzag"].includes(routing)) {
      return null;
    }
    if (columns * rows > MAX_DIAGRAM_PANELS) return { tooLarge: true, edges: [], order: [] };

    const order = getSignalOrder(
      columns,
      rows,
      startPosition,
      method === "zigzag" ? "zigzag" : routing,
    );
    const [vertical, horizontal] = startPosition.split("-");
    const startRight = horizontal === "right";
    const startBottom = vertical === "bottom";
    let paths = [];
    let powerPaths = [];
    if (method === "horizontal") {
      paths = Array.from({ length: rows }, (_, row) => order.filter((panel) => panel.row === row));
      powerPaths = paths;
    } else if (method === "vertical") {
      paths = Array.from({ length: columns }, (_, index) => {
        const column = startRight ? columns - index - 1 : index;
        return Array.from({ length: rows }, (_, rowIndex) => ({
          column,
          row: startBottom ? rows - rowIndex - 1 : rowIndex,
        }));
      });
      powerPaths = Array.from({ length: columns }, (_, index) => {
        const column = startRight ? columns - index - 1 : index;
        return Array.from({ length: rows }, (_, rowIndex) => ({
          column,
          row: rows - rowIndex - 1,
        }));
      });
    } else if (method === "zigzag") {
      paths = [order];
      powerPaths = [getSignalOrder(
        columns,
        rows,
        `bottom-${startRight ? "right" : "left"}`,
        "zigzag",
      )];
    }

    const buildEdges = (connectionPaths) => connectionPaths.flatMap((path) => (
      path.slice(1).map((panel, index) => ({ from: path[index], to: panel }))
    ));
    return {
      tooLarge: false,
      edges: buildEdges(paths),
      order,
      paths,
      powerPaths,
    };
  }

  function buildPowerRoutes(paths, feedCount, panelCount = null) {
    if (!Array.isArray(paths) || !Number.isSafeInteger(feedCount) || feedCount < 0) {
      return { valid: false, reason: "전원 인입선 수는 0 이상의 정수여야 합니다." };
    }
    const totalPanelCount = panelCount ?? paths.reduce((total, path) => total + path.length, 0);
    if (feedCount > totalPanelCount) {
      return { valid: false, reason: `전원 인입선은 패널 수(${totalPanelCount})를 넘을 수 없습니다.` };
    }
    if (paths.length === 0) {
      return {
        valid: true,
        unknown: true,
        segments: [],
        feedStarts: [],
        edges: [],
        pathCount: 0,
      };
    }
    if (feedCount > 0 && feedCount < paths.length) {
      return {
        valid: false,
        reason: `선택한 배선 방식에는 ${paths.length}개의 독립 경로가 있어 인입선도 최소 ${paths.length}개 필요합니다.`,
        pathCount: paths.length,
      };
    }

    const segmentCounts = paths.map(() => (feedCount > 0 ? 1 : 0));
    if (feedCount > 0) {
      let remaining = feedCount - paths.length;
      while (remaining > 0) {
        let target = -1;
        let longestSegment = 0;
        paths.forEach((path, index) => {
          if (segmentCounts[index] >= path.length) return;
          const currentLength = path.length / segmentCounts[index];
          if (currentLength > longestSegment) {
            longestSegment = currentLength;
            target = index;
          }
        });
        if (target < 0) {
          return { valid: false, reason: "전원 인입선 수를 경로에 배정할 수 없습니다.", pathCount: paths.length };
        }
        segmentCounts[target] += 1;
        remaining -= 1;
      }
    }

    const segments = [];
    paths.forEach((path, pathIndex) => {
      const count = segmentCounts[pathIndex] || 1;
      for (let segmentIndex = 0; segmentIndex < count; segmentIndex += 1) {
        const start = Math.floor(segmentIndex * path.length / count);
        const end = Math.floor((segmentIndex + 1) * path.length / count);
        segments.push(path.slice(start, end));
      }
    });
    const edges = segments.flatMap((segment) => (
      segment.slice(1).map((panel, index) => ({ from: segment[index], to: panel }))
    ));
    return {
      valid: true,
      unknown: false,
      segments,
      feedStarts: feedCount === 0 ? [] : segments.map((segment) => segment[0]),
      edges,
      pathCount: paths.length,
    };
  }

  function createElement(name, attributes = {}, text = "") {
    const element = document.createElementNS(SVG_NS, name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
    if (text) element.textContent = text;
    return element;
  }

  function appendEmptyMessage(svg, message) {
    svg.setAttribute("viewBox", "0 0 480 80");
    svg.append(createElement("text", {
      x: 240,
      y: 42,
      "text-anchor": "middle",
      class: "diagram-message",
    }, message));
  }

  function render(svg, {
    columns,
    rows,
    method,
    startPosition = "top-left",
    routing = "linear",
    feedCount = 0,
    showData = true,
    showPower = true,
  }) {
    svg.replaceChildren();
    svg.setAttribute("role", "img");
    const label = "LED 패널 데이터·전원 통합 연결도";
    svg.setAttribute("aria-label", label);

    const connections = buildConnections({ columns, rows, method, startPosition, routing });
    if (!connections) {
      appendEmptyMessage(svg, "LED 월 크기를 입력하면 연결도를 표시합니다.");
      return;
    }
    if (connections.tooLarge) {
      appendEmptyMessage(svg, `패널 ${MAX_DIAGRAM_PANELS}장 이하일 때 연결도를 표시합니다.`);
      return;
    }

    const powerRoutes = buildPowerRoutes(
      connections.powerPaths,
      feedCount,
      connections.order.length,
    );
    const hasDiagramNote = method === "custom" || !powerRoutes.valid;
    const width = MARGIN_X * 2 + columns * CELL_WIDTH;
    const height = MARGIN_Y * 2 + rows * CELL_HEIGHT + (hasDiagramNote ? 18 : 0);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const title = createElement("title", {}, label);
    const description = "파란색 선은 데이터 경로, 주황색 선과 화살표는 패널 간 전원 연결의 입력에서 출력 방향입니다. 주황색 원은 각 독립 경로의 전원 인입입니다. 각 패널의 연결은 입력 하나와 출력 하나를 넘지 않습니다.";
    svg.append(title, createElement("desc", {}, description));

    const xFor = (column) => MARGIN_X + column * CELL_WIDTH + CELL_WIDTH / 2;
    const yFor = (row) => MARGIN_Y + row * CELL_HEIGHT + CELL_HEIGHT / 2;
    function appendEdge({ from, to }, kind) {
      let x1 = xFor(from.column);
      let y1 = yFor(from.row);
      let x2 = xFor(to.column);
      let y2 = yFor(to.row);
      if (from.row === to.row) {
        const direction = Math.sign(x2 - x1);
        x1 += direction * (PANEL_WIDTH / 2);
        x2 -= direction * (PANEL_WIDTH / 2);
      } else {
        const direction = Math.sign(y2 - y1);
        y1 += direction * (PANEL_HEIGHT / 2);
        y2 -= direction * (PANEL_HEIGHT / 2);
      }
      if (from.row === to.row) {
        y1 += kind === "power" ? -2 : 2;
        y2 += kind === "power" ? -2 : 2;
      } else {
        x1 += kind === "power" ? -2 : 2;
        x2 += kind === "power" ? -2 : 2;
      }
      svg.append(createElement("line", {
        x1, y1, x2, y2,
        class: kind === "power" ? "diagram-edge diagram-edge-power" : "diagram-edge diagram-edge-data",
      }));
      if (kind === "data" || kind === "power") {
        const length = Math.hypot(x2 - x1, y2 - y1);
        const directionX = (x2 - x1) / length;
        const directionY = (y2 - y1) / length;
        const baseX = x2 - directionX * 5;
        const baseY = y2 - directionY * 5;
        const perpendicularX = -directionY * 2.5;
        const perpendicularY = directionX * 2.5;
        svg.append(createElement("path", {
          d: `M ${x2} ${y2} L ${baseX + perpendicularX} ${baseY + perpendicularY} L ${baseX - perpendicularX} ${baseY - perpendicularY} Z`,
          class: kind === "power" ? "diagram-arrow-power" : "diagram-arrow-data",
        }));
      }
    }
    if (showData) connections.edges.forEach((edge) => appendEdge(edge, "data"));
    if (showPower) (powerRoutes.edges || []).forEach((edge) => appendEdge(edge, "power"));

    (showPower ? powerRoutes.segments || [] : []).forEach((segment) => {
      if (!powerRoutes.feedStarts.length || !segment.length) return;
      const panel = segment[0];
      const sourcePath = connections.powerPaths.find((path) => path.some(
        (item) => item.column === panel.column && item.row === panel.row,
      ));
      const sourcePathIndex = sourcePath?.findIndex(
        (item) => item.column === panel.column && item.row === panel.row,
      ) ?? -1;
      const next = segment[1] || sourcePath?.[sourcePathIndex + 1];
      const previous = sourcePath?.[sourcePathIndex - 1];
      let directionX = 0;
      let directionY = -1;
      if (next) {
        directionX = Math.sign(next.column - panel.column);
        directionY = Math.sign(next.row - panel.row);
      } else if (previous) {
        directionX = Math.sign(panel.column - previous.column);
        directionY = Math.sign(panel.row - previous.row);
      } else if (method === "horizontal") {
        directionX = startPosition.endsWith("right") ? -1 : 1;
        directionY = 0;
      }
      const centerX = xFor(panel.column);
      const centerY = yFor(panel.row);
      const halfExtent = directionX === 0 ? PANEL_HEIGHT / 2 : PANEL_WIDTH / 2;
      const boundaryX = centerX - directionX * halfExtent;
      const boundaryY = centerY - directionY * halfExtent;
      const sourceX = boundaryX - directionX * 9;
      const sourceY = boundaryY - directionY * 9;
      svg.append(createElement("line", {
        x1: sourceX + directionX * 3,
        y1: sourceY + directionY * 3,
        x2: boundaryX,
        y2: boundaryY,
        class: "diagram-feed-line",
      }));
      svg.append(createElement("circle", {
        cx: sourceX,
        cy: sourceY,
        r: 2.5,
        class: "diagram-feed-marker",
      }));
    });

    const panelIndexes = new Map(connections.order.map((panel, index) => [`${panel.column},${panel.row}`, index + 1]));
    const panelGroup = createElement("g", { class: "diagram-panels" });
    connections.order.forEach(({ column, row }) => {
      const x = xFor(column);
      const y = yFor(row);
      panelGroup.append(createElement("rect", {
        x: x - PANEL_WIDTH / 2,
        y: y - PANEL_HEIGHT / 2,
        width: PANEL_WIDTH,
        height: PANEL_HEIGHT,
        rx: 4,
        class: "diagram-panel",
      }));
      panelGroup.append(createElement("text", {
        x,
        y: y + 1,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        class: "diagram-panel-number",
      }, String(panelIndexes.get(`${column},${row}`))));
    });
    svg.append(panelGroup);

    if (method === "custom") {
      svg.append(createElement("text", {
        x: width / 2,
        y: height - (!powerRoutes.valid ? 20 : 4),
        "text-anchor": "middle",
        class: "diagram-message",
      }, "사용자 지정 방식은 연결 위치 정보가 없어 패널 간 경로를 표시하지 않습니다."));
    }
    if (!powerRoutes.valid) {
      svg.append(createElement("text", {
        x: width / 2,
        y: height - 4,
        "text-anchor": "middle",
        class: "diagram-message diagram-message-error",
      }, powerRoutes.reason));
    }
  }

  window.PanelDiagram = { buildConnections, buildPowerRoutes, render };
})();
