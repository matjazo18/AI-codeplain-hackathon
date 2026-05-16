/* ide.js — populates the *codeplain IDE mock with workspace, file, and terminal */

const WORKSPACE = "list-app";
const FILE_NAME = "list-app.plain";

/* ── plain file content (rendered with syntax highlighting) ── */
const PLAIN_LINES = [
  `<span class="tok-com">---</span>`,
  `<span class="tok-key">description:</span> <span class="tok-str">'Build me a todo list app'</span>`,
  `<span class="tok-key">import:</span>`,
  `  - <span class="tok-mint">typescript-node-service-template</span>`,
  `  - <span class="tok-mint">saas-client-reqs</span>`,
  `<span class="tok-com">---</span>`,
  ``,
  `<span class="tok-acc">***definitions***</span>`,
  ``,
  `- <span class="tok-cls">:App:</span> is the typescript application being generated.`,
  ``,
  `<span class="tok-acc">***implementation reqs***</span>`,
  ``,
  `- <span class="tok-cls">:App:</span> targets <span class="tok-fn">TypeScript</span>.`,
  ``,
  `<span class="tok-acc">***test reqs***</span>`,
  ``,
  `- <span class="tok-cls">:App:</span> ships with tests.`,
  ``,
  `<span class="tok-acc">***functional specs***</span>`,
  ``,
  `- <span class="tok-cls">:App:</span> renders a list of todos with title and done state.`,
  `- <span class="tok-cls">:App:</span> lets the user add, toggle, and remove a todo.`,
  `- <span class="tok-cls">:App:</span> persists todos to local storage between reloads.`,
  ``,
];

/* ── header / workspace pill ── */
document.getElementById("tbWorkspaceName").textContent = WORKSPACE;
document.getElementById("sbWorkspaceLabel").textContent = WORKSPACE.toUpperCase();
document.getElementById("sbLang").textContent = "typescript";

/* ── sidebar file tree ── */
const tree = document.getElementById("tree");
tree.innerHTML = `
  <div class="row active" data-file="${FILE_NAME}">
    <span class="icon">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><path d="M14 2v6h6"></path></svg>
    </span>
    <span class="name mono">${FILE_NAME}</span>
  </div>
`;

/* ── editor tab ── */
const tabs = document.getElementById("tabs");
tabs.innerHTML = `
  <div class="tab active" role="tab">
    <span class="mono">${FILE_NAME}</span>
    <span class="x" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"></path></svg>
    </span>
  </div>
`;

/* ── breadcrumb ── */
document.getElementById("breadcrumb").innerHTML =
  `<b>${WORKSPACE}</b><span class="sep">›</span><b>${FILE_NAME}</b>`;

/* ── gutter (line numbers) ── */
const gutter = document.getElementById("gutter");
gutter.textContent = PLAIN_LINES
  .map((_, i) => String(i + 1).padStart(2, " "))
  .join("\n");

/* ── code area ── */
const codeArea = document.getElementById("codeArea");
codeArea.innerHTML = PLAIN_LINES
  .map((line) => `<div>${line || "&nbsp;"}</div>`)
  .join("");
codeArea.setAttribute("contenteditable", "false");

/* ── terminal: animated welcome + prefilled command ── */
const termBody = document.getElementById("termBody");

const TERM_LINES = [
  { cls: "term-ok", text: `welcome to *codeplain · typescript workspace` },
  { cls: "term-out", text: `workspace: ~/projects/${WORKSPACE}` },
  { cls: "term-out", text: "type `help` for commands · press ↵ to run the prefilled command below" },
];

const PROMPT_CMD = `codeplain ${FILE_NAME}`;

function appendLine(cls, text) {
  const el = document.createElement("span");
  el.className = `term-line ${cls}`;
  el.textContent = text;
  termBody.appendChild(el);
  termBody.scrollTop = termBody.scrollHeight;
}

function typeInto(node, text, speed, done) {
  let i = 0;
  const tick = () => {
    node.textContent += text[i++];
    if (i < text.length) setTimeout(tick, speed);
    else done && done();
  };
  tick();
}

function runTerminal() {
  termBody.innerHTML = "";
  let idx = 0;

  const emitLine = () => {
    if (idx >= TERM_LINES.length) {
      drawPrompt();
      return;
    }
    const { cls, text } = TERM_LINES[idx++];
    const el = document.createElement("span");
    el.className = `term-line ${cls}`;
    termBody.appendChild(el);
    typeInto(el, text, 12, () => setTimeout(emitLine, 180));
  };

  const drawPrompt = () => {
    const line = document.createElement("span");
    line.className = "term-line cmd";
    line.innerHTML = `<span class="term-path">~/${WORKSPACE}</span> <span class="term-prompt">›</span><span id="termCmd"></span><span id="termCaret" class="term-caret">▍</span>`;
    termBody.appendChild(line);
    termBody.scrollTop = termBody.scrollHeight;
    const cmdEl = document.getElementById("termCmd");
    setTimeout(() => {
      typeInto(cmdEl, " " + PROMPT_CMD, 35, () => {
        const caret = document.getElementById("termCaret");
        if (caret) caret.classList.add("blink");
      });
    }, 320);
  };

  emitLine();
}

/* caret styles (kept here to avoid editing the stylesheet) */
const style = document.createElement("style");
style.textContent = `
  .term-caret{ display: inline-block; color: var(--accent); margin-left: 1px; }
  .term-caret.blink{ animation: termblink 1s steps(1) infinite; }
  @keyframes termblink{ 50%{ opacity: 0; } }
`;
document.head.appendChild(style);

runTerminal();

/* ── clear button resets and replays the animation ── */
document.getElementById("termClear")?.addEventListener("click", runTerminal);

/* ── status bar: cursor position is static for the mock ── */
document.getElementById("sbCursor").textContent = "Ln 1, Col 1";
