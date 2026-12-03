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
    kind = "data",
    feedCount = 0,
  }) {
    svg.replaceChildren();
    svg.setAttribute("role", "img");
    const label = kind === "power" ? "LED 패널 전원 연결도" : "LED 패널 데이터 연결도";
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
    const description = kind === "power"
      ? "선택한 배선 방식의 패널 간 전원 점퍼와 참고용 전원 인입 위치입니다."
      : "선택한 배선 방식과 신호 시작 위치를 기준으로 패널 간 데이터 점퍼를 표시합니다.";
    svg.append(title, createElement("desc", {}, description));

    const markerId = `${svg.id || kind}-arrow`;
    const marker = createElement("marker", {
      id: markerId,
      viewBox: "0 0 10 10",
      refX: 8,
      refY: 5,
      markerWidth: 5,
      markerHeight: 5,
      orient: "auto-start-reverse",
    });
    marker.append(createElement("path", { d: "M 0 0 L 10 5 L 0 10 z", class: `diagram-arrow-${kind}` }));
    const defs = createElement("defs");
    defs.append(marker);
    svg.append(defs);

    const xFor = (column) => MARGIN_X + column * CELL_WIDTH + CELL_WIDTH / 2;
    const yFor = (row) => MARGIN_Y + row * CELL_HEIGHT + CELL_HEIGHT / 2;
    const lineClass = kind === "power" ? "diagram-edge diagram-edge-power" : "diagram-edge diagram-edge-data";
    connections.edges.forEach(({ from, to }) => {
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
      svg.append(createElement("line", {
        x1, y1, x2, y2,
        class: lineClass,
        ...(kind === "data" ? { "marker-end": `url(#${markerId})` } : {}),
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

    if (kind === "power" && Number.isInteger(feedCount) && feedCount > 0) {
      const feedLocations = new Map();
      for (let index = 0; index < feedCount; index += 1) {
        const panelIndex = Math.min(
          connections.order.length - 1,
          Math.floor(((index + 0.5) * connections.order.length) / feedCount),
        );
        feedLocations.set(panelIndex, (feedLocations.get(panelIndex) || 0) + 1);
      }
      feedLocations.forEach((feedsAtPanel, panelIndex) => {
        const panel = connections.order[panelIndex];
        const x = xFor(panel.column);
        const y = yFor(panel.row) - PANEL_HEIGHT / 2;
        svg.append(createElement("line", {
          x1: x,
          y1: y - 10,
          x2: x,
          y2: y,
          class: "diagram-feed-line",
        }));
        svg.append(createElement("circle", {
          cx: x,
          cy: y - 13,
          r: 7,
          class: "diagram-feed-marker",
        }));
        if (feedsAtPanel > 1) {
          svg.append(createElement("text", {
            x,
            y: y - 10,
            "text-anchor": "middle",
            class: "diagram-feed-count",
          }, String(feedsAtPanel)));
        }
      });
    }

    if (method === "custom") {
      svg.append(createElement("text", {
        x: width / 2,
        y: height - 4,
        "text-anchor": "middle",
        class: "diagram-message",
      }, "사용자 지정 방식은 연결 위치 정보가 없어 패널 간 경로를 표시하지 않습니다."));
    }
  }

  window.PanelDiagram = { buildConnections, render };
})();
