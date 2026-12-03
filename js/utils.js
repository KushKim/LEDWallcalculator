(function () {
  function formatNumber(value) {
    return value.toLocaleString("ko-KR");
  }

  function formatMeters(value) {
    return `${Number(value.toFixed(2))}m`;
  }

  window.AppUtils = { formatNumber, formatMeters };
})();
