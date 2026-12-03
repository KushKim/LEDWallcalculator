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
    const edges = [];
    if (method === "zigzag") {
      for (let index = 1; index < order.length; index += 1) {
        edges.push({ from: order[index - 1], to: order[index] });
      }
    } else if (method === "horizontal") {
      for (let row = 0; row < rows; row += 1) {
        const orderedRow = order.filter((panel) => panel.row === row);
        for (let index = 1; index < orderedRow.length; index += 1) {
          edges.push({ from: orderedRow[index - 1], to: orderedRow[index] });
        }
      }
    } else if (method === "vertical") {
      const [vertical, horizontal] = startPosition.split("-");
      const startBottom = vertical === "bottom";
      const startRight = horizontal === "right";
      for (let line = 0; line < columns; line += 1) {
        const column = startRight ? columns - line - 1 : line;
        const orderedColumn = Array.from({ length: rows }, (_, index) => {
          const row = startBottom ? rows - index - 1 : index;
          return { column, row };
        });
        for (let index = 1; index < orderedColumn.length; index += 1) {
          edges.push({ from: orderedColumn[index - 1], to: orderedColumn[index] });
        }
      }
    }
    return { tooLarge: false, edges, order };
  }

  function distributeFeedCount(order, feedCount) {
    if (!Array.isArray(order) || order.length === 0
      || !Number.isSafeInteger(feedCount) || feedCount < 0) {
      return null;
    }
    return order.map((_, index) => (
      Math.round((index + 1) * feedCount / order.length)
      - Math.round(index * feedCount / order.length)
    ));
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

    const width = MARGIN_X * 2 + columns * CELL_WIDTH;
    const height = MARGIN_Y * 2 + rows * CELL_HEIGHT;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const title = createElement("title", {}, label);
    const description = "파란색 실선과 화살표는 데이터 연결 방향, 주황색 점선은 전원 점퍼, 주황색 원과 선은 입력 수량에 따라 균등 배치한 전원 인입 예시입니다.";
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
      if (kind === "data") {
        const length = Math.hypot(x2 - x1, y2 - y1);
        const directionX = (x2 - x1) / length;
        const directionY = (y2 - y1) / length;
        const baseX = x2 - directionX * 5;
        const baseY = y2 - directionY * 5;
        const perpendicularX = -directionY * 2.5;
        const perpendicularY = directionX * 2.5;
        svg.append(createElement("path", {
          d: `M ${x2} ${y2} L ${baseX + perpendicularX} ${baseY + perpendicularY} L ${baseX - perpendicularX} ${baseY - perpendicularY} Z`,
          class: "diagram-arrow-data",
        }));
      }
    }
    connections.edges.forEach((edge) => {
      appendEdge(edge, "power");
      appendEdge(edge, "data");
    });

    const feedCounts = distributeFeedCount(connections.order, feedCount);
    if (feedCounts) {
      feedCounts.forEach((feedsAtPanel, panelIndex) => {
        if (feedsAtPanel < 1) return;
        const panel = connections.order[panelIndex];
        const centerX = xFor(panel.column);
        const panelTop = yFor(panel.row) - PANEL_HEIGHT / 2;
        const visibleFeeds = Math.min(feedsAtPanel, 4);
        const spacing = 6;
        for (let feed = 0; feed < visibleFeeds; feed += 1) {
          const x = centerX + (feed - (visibleFeeds - 1) / 2) * spacing;
          svg.append(createElement("line", {
            x1: x,
            y1: panelTop - 9,
            x2: x,
            y2: panelTop,
            class: "diagram-feed-line",
          }));
          svg.append(createElement("circle", {
            cx: x,
            cy: panelTop - 12,
            r: 2.5,
            class: "diagram-feed-marker",
          }));
        }
        if (feedsAtPanel > visibleFeeds) {
          svg.append(createElement("text", {
            x: centerX + 14,
            y: panelTop - 9,
            class: "diagram-feed-count",
          }, `×${feedsAtPanel}`));
        }
      });
    }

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
        y: height - 4,
        "text-anchor": "middle",
        class: "diagram-message",
      }, "사용자 지정 방식은 연결 위치 정보가 없어 패널 간 경로를 표시하지 않습니다."));
    }
  }

  window.PanelDiagram = { buildConnections, distributeFeedCount, render };
})();
