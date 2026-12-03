(function () {
  function encodeCsv(rows) {
    const escapeCell = (value) => {
      const rawText = value === null || value === undefined ? "" : String(value);
      const text = /^[\t\r ]*[=+\-@]/.test(rawText) ? `'${rawText}` : rawText;
      return `"${text.replaceAll('"', '""')}"`;
    };
    return `\uFEFF${rows.map((row) => row.map(escapeCell).join(",")).join("\r\n")}`;
  }

  function downloadCsv(rows, filename) {
    const blob = new Blob([encodeCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function preparePreview(printSheet, previewContent, itemCount) {
    previewContent.replaceChildren();
    const clone = printSheet.cloneNode(true);
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
    const sourceCanvases = printSheet.querySelectorAll("canvas");
    const clonedCanvases = clone.querySelectorAll("canvas");
    sourceCanvases.forEach((canvas, index) => {
      const copy = clonedCanvases[index];
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext("2d").drawImage(canvas, 0, 0);
    });
    previewContent.append(clone);
    return Math.max(1, 1 + Math.ceil(Math.max(0, itemCount - 16) / 28));
  }

  window.Printer = { encodeCsv, downloadCsv, preparePreview };
})();
