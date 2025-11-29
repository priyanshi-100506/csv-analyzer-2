import axios from "axios";

function isNumber(n) {
  return typeof n === "number" && !isNaN(n);
}

function computeStatistics(rows) {
  if (!rows || !rows.length) return {};
  const cols = Object.keys(rows[0]);
  const stats = {};
  cols.forEach(col => {
    const values = rows.map(r => r[col]).filter(v => v !== null && v !== undefined && v !== "");
    const numericVals = values.filter(isNumber);
    const missing = rows.length - values.length;
    stats[col] = {
      count: rows.length,
      missing,
      unique: Array.from(new Set(values)).length,
    };
    if (numericVals.length) {
      const sum = numericVals.reduce((a,b)=>a+b,0);
      stats[col].mean = sum / numericVals.length;
      stats[col].min = Math.min(...numericVals);
      stats[col].max = Math.max(...numericVals);
      stats[col].median = numericVals.sort((a,b)=>a-b)[Math.floor(numericVals.length/2)];
      stats[col].isNumeric = true;
    } else {
      stats[col].isNumeric = false;
    }
  });
  return stats;
}

function buildChartDataFromStats(stats, rows) {
  const numericCols = Object.keys(stats).filter(k=>stats[k].isNumeric);
  if (!numericCols.length) return null;
  const col = numericCols[0];
  const labels = rows.map((r,i) => {
    const textCol = Object.keys(rows[0]).find(c => !stats[c].isNumeric);
    return textCol ? String(rows[i][textCol] || `#${i+1}`) : `#${i+1}`;
  });
  const data = rows.map(r => Number(r[col]) || 0);
  return {
    type: "bar",
    labels,
    datasets: [
      {
        label: col,
        data
      }
    ]
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const { rows } = req.body;
  if (!rows || !Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ error: "Invalid rows" });
  }

  try {
    const statistics = computeStatistics(rows);
    const chartData = buildChartDataFromStats(statistics, rows);

    const maxRowsPreview = Math.min(rows.length, 30);
    const previewRows = rows.slice(0, maxRowsPreview).map(r => JSON.stringify(r)).join("\n");

    const prompt = `You are a data analysis assistant. Analyze the CSV data (rows as JSON). Return ONLY valid JSON with keys: summary (string), insights (array of strings), recommendations (string), chartSuggestion (optional string), chartData (optional object with labels and datasets).\n\nData preview (first ${maxRowsPreview} rows):\n${previewRows}\n\nAlso consider these computed statistics: ${JSON.stringify(statistics)}\n\nReturn only JSON.`;

    const hfUrl = process.env.HF_API_URL;
    const hfKey = process.env.HF_API_KEY;

    let hfText = "";
    if (hfUrl && hfKey) {
      const hfResp = await axios.post(hfUrl, { inputs: prompt }, {
        headers: {
          Authorization: `Bearer ${hfKey}`,
          "Content-Type": "application/json"
        },
        timeout: 60000
      });

      if (hfResp.data) {
        if (typeof hfResp.data === "string") hfText = hfResp.data;
        else if (Array.isArray(hfResp.data) && hfResp.data[0] && hfResp.data[0].generated_text) hfText = hfResp.data[0].generated_text;
        else if (hfResp.data.generated_text) hfText = hfResp.data.generated_text;
        else if (hfResp.data[0] && hfResp.data[0].text) hfText = hfResp.data[0].text;
        else if (hfResp.data.output && hfResp.data.output[0] && hfResp.data.output[0].content) {
          const out = hfResp.data.output[0].content;
          hfText = typeof out === "string" ? out : (out && out[0] && out[0].text ? out[0].text : "");
        }
      }
    }

    let parsed = null;
    if (hfText) {
      try {
        const jsonMatch = hfText.match(/\{[\s\S]*\}/);
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(hfText);
      } catch (e) {
        // ignore parse error
      }
    }

    if (!parsed) {
      parsed = {
        summary: `Dataset has ${rows.length} rows and ${Object.keys(rows[0]).length} columns.`,
        insights: [],
        recommendations: "",
        chartSuggestion: "",
        chartData: null
      };
    }

    const responsePayload = {
      summary: parsed.summary || "",
      insights: Array.isArray(parsed.insights) ? parsed.insights : (parsed.insights ? [parsed.insights] : []),
      recommendations: parsed.recommendations || "",
      chartSuggestion: parsed.chartSuggestion || null,
      statistics,
      chartData: parsed.chartData || chartData || null
    };

    return res.status(200).json(responsePayload);

  } catch (err) {
    console.error("Error in /api/analyze:", err && err.response ? err.response.data || err.response.statusText : err.message);
    return res.status(500).json({ error: "Analysis failed" });
  }
}
