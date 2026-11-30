/**
 * CONNECT OS — Calculator (Standard & Scientific, History, Memory, Keyboard Support)
 */
export function mountCalculator(container) {
  let expr = "";
  let display = "0";
  let sciMode = false;
  let memory = 0;
  let history = [];

  container.innerHTML = `
    <div class="calc-wrap">
      <div class="d-flex justify-content-between align-items-center">
        <button class="cos-btn-ghost" id="calc-mode-btn">Scientific</button>
        <button class="cos-btn-ghost" id="calc-hist-btn">History (0)</button>
      </div>
      <div class="calc-display">
        <div class="calc-expr" id="calc-expr"></div>
        <div class="calc-val" id="calc-val">0</div>
      </div>
      <div id="calc-hist-panel" class="hidden p-2 rounded small" style="background:var(--surface-card);max-height:110px;overflow-y:auto"></div>
      <div class="calc-grid" id="calc-grid"></div>
    </div>
  `;

  const exprEl = container.querySelector("#calc-expr");
  const valEl = container.querySelector("#calc-val");
  const gridEl = container.querySelector("#calc-grid");
  const histPanel = container.querySelector("#calc-hist-panel");
  const histBtn = container.querySelector("#calc-hist-btn");

  const STD_KEYS = [
    ["AC", "fn"], ["(", "fn"], [")", "fn"], ["/", "op"],
    ["7", ""], ["8", ""], ["9", ""], ["*", "op"],
    ["4", ""], ["5", ""], ["6", ""], ["-", "op"],
    ["1", ""], ["2", ""], ["3", ""], ["+", "op"],
    ["0", ""], [".", ""], ["DEL", "fn"], ["=", "op"],
  ];

  const SCI_KEYS = [
    ["sin", "fn"], ["cos", "fn"], ["tan", "fn"], ["log", "fn"], ["ln", "fn"],
    ["√", "fn"], ["x²", "fn"], ["^", "fn"], ["π", "fn"], ["e", "fn"],
    ["MC", "fn"], ["MR", "fn"], ["M+", "fn"], ["AC", "fn"], ["/", "op"],
    ["7", ""], ["8", ""], ["9", ""], ["(", "fn"], ["*", "op"],
    ["4", ""], ["5", ""], ["6", ""], [")", "fn"], ["-", "op"],
    ["1", ""], ["2", ""], ["3", ""], ["%", "fn"], ["+", "op"],
    ["0", ""], [".", ""], ["DEL", "fn"], ["±", "fn"], ["=", "op"],
  ];

  function evaluateExpr(raw) {
    const transformed = raw
      .replace(/π/g, "Math.PI")
      .replace(/\be\b/g, "Math.E")
      .replace(/sin\(/g, "Math.sin(")
      .replace(/cos\(/g, "Math.cos(")
      .replace(/tan\(/g, "Math.tan(")
      .replace(/log\(/g, "Math.log10(")
      .replace(/ln\(/g, "Math.log(")
      .replace(/√\(/g, "Math.sqrt(")
      .replace(/\^/g, "**");
    const result = Function(`"use strict"; return (${transformed})`)();
    if (typeof result !== "number" || !Number.isFinite(result)) throw new Error("Invalid");
    return Number(result.toPrecision(12));
  }

  function press(key) {
    if (key === "AC") {
      expr = "";
      display = "0";
    } else if (key === "DEL") {
      expr = expr.slice(0, -1);
      display = expr || "0";
    } else if (key === "=") {
      try {
        const res = evaluateExpr(expr || display);
        history.unshift(`${expr || display} = ${res}`);
        histBtn.textContent = `History (${history.length})`;
        histPanel.innerHTML = history.slice(0, 12).map((h) => `<div class="py-1 border-bottom" style="border-color:var(--border-subtle) !important">${h}</div>`).join("");
        expr = String(res);
        display = String(res);
      } catch {
        display = "Error";
      }
    } else if (["sin", "cos", "tan", "log", "ln", "√"].includes(key)) {
      expr += `${key}(`;
      display = expr;
    } else if (key === "x²") {
      expr = `(${expr || display})**2`;
      display = expr;
    } else if (key === "±") {
      if (expr.startsWith("-")) expr = expr.slice(1);
      else expr = "-" + (expr || display);
      display = expr;
    } else if (key === "MC") {
      memory = 0;
    } else if (key === "MR") {
      expr += String(memory);
      display = expr;
    } else if (key === "M+") {
      memory += Number(display) || 0;
    } else {
      expr += key;
      display = expr;
    }
    exprEl.textContent = expr;
    valEl.textContent = display;
  }

  function renderGrid() {
    const keys = sciMode ? SCI_KEYS : STD_KEYS;
    gridEl.classList.toggle("sci", sciMode);
    gridEl.innerHTML = keys
      .map(([label, cls]) => `<button type="button" class="calc-key ${cls}" data-k="${label}">${label}</button>`)
      .join("");
    gridEl.querySelectorAll("[data-k]").forEach((b) => {
      b.onclick = () => press(b.dataset.k);
    });
  }

  container.querySelector("#calc-mode-btn").onclick = (e) => {
    sciMode = !sciMode;
    e.target.textContent = sciMode ? "Standard" : "Scientific";
    renderGrid();
  };
  histBtn.onclick = () => histPanel.classList.toggle("hidden");

  renderGrid();
}
