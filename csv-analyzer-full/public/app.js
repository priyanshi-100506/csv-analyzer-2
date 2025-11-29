/* app.js - UI logic: drag/drop, PapaParse parsing, POST to /api/analyze, Chart rendering */
const fileArea = document.getElementById("file-upload-area");
const fileInput = document.getElementById("csv-upload");
const fileButton = document.getElementById("file-input-button");
const fileInfo = document.getElementById("file-info");
const fileNameSpan = document.getElementById("file-name");
const analyzeBtn = document.getElementById("analyze-btn");
const loader = document.getElementById("loader");
const resultsSection = document.getElementById("results-section");
const summaryContent = document.getElementById("summary-content");
const insightsContent = document.getElementById("insights-content");
const recommendationsContent = document.getElementById("recommendations-content");
const statisticsContent = document.getElementById("statistics-content");
const chartCanvas = document.getElementById("data-chart");

let parsedData = null;
let chartInstance = null;

fileButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", handleFiles);

fileArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  fileArea.classList.add("dragover");
});
fileArea.addEventListener("dragleave", () => fileArea.classList.remove("dragover"));
fileArea.addEventListener("drop", (e) => {
  e.preventDefault();
  fileArea.classList.remove("dragover");
  const dt = e.dataTransfer;
  const files = dt.files;
  handleFiles({ target: { files } });
});

function handleFiles(e) {
  const file = e.target.files[0];
  if (!file) return;
  fileNameSpan.textContent = file.name;
  fileInfo.classList.add("active");

  Papa.parse(file, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
    complete: function(results) {
      parsedData = results.data;
      analyzeBtn.disabled = false;
    },
    error: function(err) {
      alert("Failed to parse CSV: " + err.message);
    }
  });
}

analyzeBtn.addEventListener("click", async () => {
  if (!parsedData) return;
  showLoader(true);

  try {
    const resp = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: parsedData })
    });

    if (!resp.ok) {
      const txt = await resp.text();
      throw new Error(txt || "API Error");
    }

    const result = await resp.json();
    showResults(result);
  } catch (err) {
    console.error(err);
    alert("Analysis failed: " + err.message);
  } finally {
    showLoader(false);
  }
});

function showLoader(show) {
  loader.style.display = show ? "block" : "none";
}

function showResults(result) {
  resultsSection.classList.add("active");
  summaryContent.innerHTML = result.summary ? `<p>${escapeHtml(result.summary)}</p>` : "<p>No summary</p>";

  insightsContent.innerHTML = "";
  if (Array.isArray(result.insights) && result.insights.length) {
    const ul = document.createElement("ul");
    result.insights.forEach(i => {
      const li = document.createElement("li");
      li.textContent = i;
      ul.appendChild(li);
    });
    insightsContent.appendChild(ul);
  } else {
    insightsContent.innerHTML = "<p>No insights</p>";
  }

  recommendationsContent.innerHTML = result.recommendations ? `<p>${escapeHtml(result.recommendations)}</p>` : "<p>No recommendations</p>";

  statisticsContent.innerHTML = "";
  if (result.statistics) {
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(result.statistics, null, 2);
    statisticsContent.appendChild(pre);
  } else {
    statisticsContent.innerHTML = "<p>No statistics</p>";
  }

  if (result.chartData && result.chartData.labels && result.chartData.datasets) {
    renderChart(result.chartData);
  } else {
    const fallback = tryBuildFallbackChart(parsedData);
    if (fallback) renderChart(fallback);
  }
}

function renderChart(chartData) {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
  chartInstance = new Chart(chartCanvas.getContext("2d"), {
    type: chartData.type || "bar",
    data: {
      labels: chartData.labels,
      datasets: chartData.datasets
    },
    options: chartData.options || { responsive: true }
  });
}

function tryBuildFallbackChart(rows) {
  if (!rows || !rows.length) return null;
  const keys = Object.keys(rows[0]);
  let numericKey = null;
  for (const k of keys) {
    if (rows.every(r => typeof r[k] === 'number' && !isNaN(r[k]))) {
      numericKey = k;
      break;
    }
  }
  if (!numericKey) return null;
  const labels = rows.map((r,i) => r[Object.keys(r)[0]] || `#${i+1}`);
  const data = rows.map(r => r[numericKey]);
  return {
    labels,
    datasets: [{ label: numericKey, data }]
  };
}

function escapeHtml(unsafe) {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
