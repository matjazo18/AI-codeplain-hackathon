/* App: prompt → multi-step Q&A → generated .plain file
   Two mount points: #promptRoot (hero CTA) and #demoRoot (split-pane spec/output)
*/
const { useState, useEffect, useMemo, useRef } = React;

/* ───────── shared state via a tiny event bus ─────────
   Allows PromptCard (hero) and DemoCard (split panes) to stay in sync
   without lifting a full provider above two ReactDOM roots.
*/
const bus = (() => {
  const subs = new Set();
  return {
    state: {
      phase: "idle", // 'idle' | 'streaming' | 'qna' | 'describing' | 'generating' | 'done'
      prompt: "",
      answers: {}, // { qid: optionId }
      stepIdx: 0,
      plainReady: false,
      followupSeed: 0, // bump to push text into the followup input
      followupText: ""
    },
    set(patch) {
      this.state = { ...this.state, ...patch };
      subs.forEach((fn) => fn(this.state));
    },
    sub(fn) {subs.add(fn);fn(this.state);return () => subs.delete(fn);}
  };
})();

function useBus() {
  const [s, setS] = useState(bus.state);
  useEffect(() => bus.sub(setS), []);
  return s;
}

/* ───────── question set — fundamentals for the user's idea ───────── */
const QUESTIONS = [
{
  id: "audience",
  title: "who's the primary user?",
  sub: "we'll gate signup and tune the social graph around them.",
  options: [
  { id: "uni", label: "university students", sub: "gated by .edu email" },
  { id: "hs", label: "high-school athletes", sub: "school-verified accounts" },
  { id: "both", label: "anyone in school", sub: "grade 9 through college" },
  { id: "broad", label: "any young adult", sub: "open signup, no verification" }]
},
{
  id: "activity",
  title: "what counts as an activity?",
  sub: "drives the logger, the feed schema, and the leaderboards.",
  options: [
  { id: "assignments", label: "assignments only", sub: "homework, problem sets, essays" },
  { id: "study", label: "assignments + study sessions", sub: "focused work blocks too" },
  { id: "any", label: "any school work", sub: "incl. projects, labs, exam prep" },
  { id: "all", label: "school work + reading", sub: "active + passive learning" }]
},
{
  id: "social",
  title: "how do users motivate each other?",
  sub: "this is the engagement loop, pick the core mechanic.",
  options: [
  { id: "kudos", label: "kudos & comments", sub: "lightweight reactions on every post" },
  { id: "challenges", label: "weekly challenges", sub: "group goals, cohort vs cohort" },
  { id: "leaderboards", label: "school leaderboards", sub: "weekly + all-time rankings" },
  { id: "streaks", label: "streaks & badges", sub: "consistency as the reward" }]
},
{
  id: "record",
  title: "how do activities get recorded?",
  sub: "decides what we wire into the mobile build first.",
  options: [
  { id: "timer", label: "live pomodoro timer", sub: "track focused sessions in-app" },
  { id: "lms", label: "LMS sync", sub: "canvas, moodle, google classroom" },
  { id: "manual", label: "manual entry", sub: "log after the fact" },
  { id: "all", label: "all of the above", sub: "let users pick per-activity" }]
},
{
  id: "scope",
  title: "what's the social scope?",
  sub: "controls who can see and react to each post.",
  options: [
  { id: "friends", label: "friends only", sub: "private graph, mutual follows" },
  { id: "school", label: "school-wide", sub: "anyone at your campus can see" },
  { id: "public", label: "fully public", sub: "discoverable like strava" },
  { id: "clubs", label: "private clubs", sub: "interest-based groups only" }]
}];


/* ───────── PromptCard — lives in the hero, always visible & usable ───────── */
function PromptCard() {
  const s = useBus();
  const [draft, setDraft] = useState("");
  const isLoading = s.phase === "generating";
  const inFlow = s.phase !== "idle";

  // examples that prefill the textarea — short, simple, single row of 3
  const examples = [
  "strava for school work",
  "url shortener",
  "discord bot"];


  const submit = () => {
    const v = draft.trim();
    if (!v) return;

    if (s.phase === "idle") {
      // first prompt → stream reaction → then Q&A
      bus.set({ phase: "streaming", prompt: v, stepIdx: 0, answers: {} });
      setDraft("");
      setTimeout(() => {
        document.getElementById("questionsRoot")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } else if (s.phase === "streaming") {
      // ignore additional submits while streaming
    } else if (s.phase === "qna") {
      // refining the prompt mid-Q&A → update prompt, keep answers
      bus.set({ prompt: s.prompt + " — " + v });
      setDraft("");
    } else if (s.phase === "done") {
      // post-generation refinement → re-run generation with appended context
      bus.set({ phase: "generating", prompt: s.prompt + " — " + v });
      setDraft("");
      setTimeout(() => bus.set({ phase: "done" }), 2400);
      setTimeout(() => {
        document.getElementById("demoRoot")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  };

  // hide the whole hero section (title, subtitle, prompt, chips) once we're past idle
  // and vertically center the stream/questions section in its place
  useEffect(() => {
    const hero = document.querySelector(".hero");
    if (hero) hero.style.display = inFlow ? "none" : "";
    const qwrap = document.querySelector(".questions-wrap");
    if (qwrap) qwrap.classList.toggle("centered", inFlow && s.phase !== "generating" && s.phase !== "done");
  }, [inFlow, s.phase]);

  const placeholder = s.phase === "idle"
    ? "describe what you want to build in plain language…"
    : s.phase === "done"
      ? "ask for changes to improve the plain file…"
      : "add more context to your prompt…";

  if (inFlow) return null;

  return (
    <>
      <PromptInput
        value={draft}
        onValueChange={setDraft}
        onSubmit={submit}
        isLoading={isLoading}
        placeholder={placeholder} />

      <div className="examples-grid">
        {examples.map((ex, i) =>
          <button
            key={i}
            className="example-chip"
            onClick={() => setDraft(ex)}>
            <span className="caret">›</span>
            <span>{ex}</span>
          </button>
        )}
      </div>
    </>);

}

/* ───────── DemoCard — hidden during idle/qna; shows loading then .plain ───────── */
function DemoCard() {
  const s = useBus();
  const visible = s.phase === "generating" || s.phase === "done";

  // toggle the outer .demo-wrap section so its padding & dark chrome don't show
  useEffect(() => {
    const wrap = document.querySelector(".demo-wrap");
    if (wrap) wrap.style.display = visible ? "" : "none";
  }, [visible]);

  if (!visible) return null;
  if (s.phase === "generating") return <WorkingState />;
  return <GeneratedPlain />;
}

/* ───────── FollowUpPrompt — refine the generated .plain; rendered OUTSIDE the dark canvas ───────── */
function FollowUpPrompt() {
  const s = useBus();
  const [draft, setDraft] = useState("");
  const lastSeed = useRef(0);
  const visible = s.phase === "done" && s.plainReady;

  useEffect(() => {
    const wrap = document.querySelector(".followup-wrap-outer");
    if (!wrap) return;
    wrap.style.display = visible ? "" : "none";
    if (visible) {
      requestAnimationFrame(() => {
        wrap.scrollIntoView({ behavior: "smooth", block: "end" });
      });
    }
  }, [visible]);

  useEffect(() => {
    if (s.followupSeed && s.followupSeed !== lastSeed.current && s.followupText) {
      lastSeed.current = s.followupSeed;
      setDraft((prev) => {
        const sep = prev.trim() ? prev.replace(/\s+$/, "") + "\n\n> " : "> ";
        return sep + s.followupText + "\n\n";
      });
    }
  }, [s.followupSeed, s.followupText]);

  if (!visible) return null;

  const submit = () => {
    const v = draft.trim();
    if (!v) return;
    bus.set({ phase: "generating", prompt: s.prompt + ", " + v });
    setDraft("");
    setTimeout(() => bus.set({ phase: "done" }), 2400);
  };

  return (
    <PromptInput
      value={draft}
      onValueChange={setDraft}
      onSubmit={submit}
      placeholder="ask for changes, or select text in the spec and 'add to chat'…" />);
}

/* "working on your plain file" loading state */
function WorkingState() {
  const [lines, setLines] = useState([]);
  useEffect(() => {
    const seq = [
      "parsing prompt → tokens",
      "matching templates",
      "drafting ***definitions",
      "drafting ***implementation reqs",
      "drafting ***test reqs",
      "drafting ***functional specs",
      "writing spec.plain",
    ];
    let t = 0;
    seq.forEach((l) => {
      t += 240 + Math.random() * 100;
      setTimeout(() => setLines((arr) => [...arr, l]), t);
    });
  }, []);
  return (
    <div className="working">
      <div className="spinner" aria-hidden="true"></div>
      <div className="working-title">working on your plain file</div>
      <div className="gen-log" aria-live="polite">
        {lines.map((l, i) =>
          <div key={i} className="line"><span className="tick">✓</span>{l}</div>
        )}
      </div>
    </div>);
}

function stackToLang(stack) {
  return { py: "python", ts: "typescript", go: "go", rs: "rust" }[stack] || "python";
}

/* ───────── default spec (left) — recreates the trello-client.plain image ───────── */
function DefaultSpec() {
  return (
    <div className="codecard">
      <div className="file">trello-client.plain</div>
      <pre>{`---
description: 'Trello client application'
import:
  - python-console-app-template
  - saas-client-reqs
---

`}<span className="tok-acc">***definitions***</span>{`

- :API: is the API of the 3rd party SaaS service.

- :ListOfUsers: is the list of users of the 3rd party SaaS
service.

`}<span className="tok-acc">***implementation reqs***</span>{`

- The resource [trello-openapi.json]`}<span className="tok-link">(trello-openapi.json)</span>{`
describes :API:.

`}<span className="tok-acc">***test reqs***</span>{`

- The resource [trello-credentials.json]`}<span className="tok-link">(trello-credentials.json)</span>{`
contains credentials that can be used for testing.

`}<span className="tok-acc">***functional specs***</span>{`

- :App: should take credentials json as the only positional
argument.

- :App: should authenticate with :API:.

- :App: should fetch :ListOfUsers: from :API: and print
them to the console.
`}</pre>
    </div>);

}

/* default code (right) — python output matching the screenshot vibe */
function DefaultCode() {
  return (
    <div className="codecard">
      <div className="file">trello-client.py</div>
      <pre>{`  `}<span className="tok-strike">def</span>{` `}<span className="tok-fn">main</span>{`(args=None):
      `}<span className="tok-com"># Authenticate with the Trello API</span>{`
      creds = `}<span className="tok-fn">load_credentials</span>{`(args.creds)
      client = `}<span className="tok-fn">TrelloClient</span>{`(
          api_key=creds[`}<span className="tok-str">"api_key"</span>{`],
          token=creds[`}<span className="tok-str">"token"</span>{`],
      )

      `}<span className="tok-com"># Fetch list of users</span>{`
      users = client.`}<span className="tok-fn">list_members</span>{`()

      `}<span className="tok-key">for</span>{` u `}<span className="tok-key">in</span>{` users:
          `}<span className="tok-fn">print</span>{`(`}<span className="tok-str">{`f"{u.full_name} <{u.email}>"`}</span>{`)


  `}<span className="tok-key">if</span>{` __name__ == `}<span className="tok-str">"__main__"</span>{`:
      parser = argparse.`}<span className="tok-fn">ArgumentParser</span>{`()
      parser.`}<span className="tok-fn">add_argument</span>{`(`}<span className="tok-str">"creds"</span>{`)
      `}<span className="tok-fn">main</span>{`(parser.`}<span className="tok-fn">parse_args</span>{`())
`}</pre>
    </div>);

}

/* ───────── Q&A wizard ───────── */
function QnaWizard() {
  const s = useBus();
  const step = QUESTIONS[s.stepIdx];
  const selected = s.answers[step.id];
  const isLast = s.stepIdx === QUESTIONS.length - 1;
  const canNext = !!selected;

  const choose = (optId) => {
    bus.set({ answers: { ...s.answers, [step.id]: optId } });
  };
  const next = () => {
    if (!canNext) return;
    if (isLast) {
      bus.set({ phase: "generating" });
      // simulate generation
      setTimeout(() => bus.set({ phase: "done" }), 2200);
    } else {
      bus.set({ stepIdx: s.stepIdx + 1 });
    }
  };
  const back = () => {
    if (s.stepIdx === 0) {
      bus.set({ phase: "idle", answers: {}, stepIdx: 0 });
    } else {
      bus.set({ stepIdx: s.stepIdx - 1 });
    }
  };

  return (
    <div className="codecard">
      <div className="file" style={{ display: "flex", justifyContent: "space-between" }}>
        <span>clarifying questions</span>
        <span style={{ color: "#777" }}>{s.stepIdx + 1} / {QUESTIONS.length}</span>
      </div>
      <div className="qna">
        <div className="stepbar">
          <span>step {s.stepIdx + 1}</span>
          <div className="dots" aria-hidden="true">
            {QUESTIONS.map((_, i) => <i key={i} className={i <= s.stepIdx ? "on" : ""}></i>)}
          </div>
        </div>

        <div className="recap">
          <span style={{ color: "#5b6249" }}>// your prompt: </span>
          <b>{s.prompt}</b>
        </div>

        <h3>
          <span className="num">{String(s.stepIdx + 1).padStart(2, "0")}.</span>
          {step.title}
        </h3>
        <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: 12, color: "#777", marginTop: -6 }}>
          {step.sub}
        </div>

        <div className={"opts" + (step.cols === 1 ? " col" : "")}>
          {step.options.map((o) =>
          <button
            key={o.id}
            className={"opt" + (selected === o.id ? " sel" : "")}
            onClick={() => choose(o.id)}>
            
              <span>{o.label}</span>
              <span className="opt-sub">{o.sub}</span>
            </button>
          )}
        </div>

        <div className="actions">
          <button className="btn-ghost" onClick={back}>
            {s.stepIdx === 0 ? "← cancel" : "← back"}
          </button>
          <button className="btn-primary" disabled={!canNext} onClick={next}>
            {isLast ? "generate ***plain" : "continue"}
            <span>›</span>
          </button>
        </div>
      </div>
    </div>);

}

/* live plan preview while answering questions (right pane) */
function PlanPreview() {
  const s = useBus();
  const kind = QUESTIONS[0].options.find((o) => o.id === s.answers.kind);
  const stack = QUESTIONS[1].options.find((o) => o.id === s.answers.stack);
  const auth = QUESTIONS[2].options.find((o) => o.id === s.answers.auth);
  const tests = QUESTIONS[3].options.find((o) => o.id === s.answers.tests);
  const remaining = 4 - Object.keys(s.answers).length;
  const val = (o) => o ? `"${o.label || o.sub}"` : "—";

  return (
    <div className="codecard">
      <div className="file">plan.preview</div>
      <pre>
{`# building plan…\n\n`}
<span className="tok-com">{`// updates live as you answer`}</span>
{`\n\n`}
<span className="tok-acc">template</span>{`     `}<span className="tok-str">{kind ? `"${kind.sub}"` : "—"}</span>{`\n`}
<span className="tok-acc">runtime</span>{`      `}<span className="tok-str">{val(stack)}</span>{`\n`}
<span className="tok-acc">toolchain</span>{`    `}<span className="tok-str">{stack ? `"${stack.sub}"` : "—"}</span>{`\n`}
<span className="tok-acc">auth</span>{`         `}<span className="tok-str">{val(auth)}</span>{`\n`}
<span className="tok-acc">test_scope</span>{`   `}<span className="tok-str">{val(tests)}</span>
{`\n\n`}
<span className="tok-com">{`// once complete, *codeplain emits a ***plain\n// spec file and the production-ready source.`}</span>
{`\n\n`}
<span className="tok-key">status</span>{`: `}
<span style={{ color: "var(--accent)" }}>
  {remaining > 0 ? `awaiting answers (${remaining} remaining)` : "ready to generate ›"}
</span>
{`\n`}
      </pre>
    </div>);

}

/* generating state — both panes */
function GeneratingPane({ side }) {
  const [lines, setLines] = useState([]);
  useEffect(() => {
    const seq = side === "spec" ?
    [
    "parsing prompt → tokens",
    "matching templates · 2 candidates",
    "selecting saas-client-reqs",
    "drafting ***definitions",
    "drafting ***implementation reqs",
    "drafting ***test reqs",
    "drafting ***functional specs",
    "writing spec.plain ✓"] :

    [
    "loading template runtime",
    "scaffolding project tree",
    "resolving dependencies",
    "wiring credentials loader",
    "emitting client module",
    "emitting cli entrypoint",
    "running test suite · 12 passing",
    "build artifact ready ✓"];

    let t = 0;
    seq.forEach((l, i) => {
      t += 200 + Math.random() * 80;
      setTimeout(() => setLines((arr) => [...arr, l]), t);
    });
  }, [side]);

  return (
    <div className="codecard">
      <div className="file">{side === "spec" ? "generating spec…" : "generating code…"}</div>
      <div className="generating">
        <div className="spinner" aria-hidden="true"></div>
        <div className="gen-log" aria-live="polite">
          {lines.map((l, i) =>
          <div key={i} className="line" style={{ animationDelay: "0ms" }}>
              <span className="tick">✓</span>{l}
            </div>
          )}
        </div>
      </div>
    </div>);

}

/* ───────── DONE state ─────────
   Compose a personalized .plain file from the user's prompt + answers.
*/
function deriveName(prompt) {
  const t = (prompt || "").toLowerCase();
  // crude noun-extraction for filename
  const m = t.match(/\b([a-z][a-z0-9-]{2,18})\s+(client|service|app|cli|worker|api|bot)\b/);
  if (m) return `${m[1]}-${m[2]}`;
  const first = t.match(/\b([a-z][a-z0-9-]{3,20})\b/);
  return first ? first[1] + "-app" : "my-app";
}

function GeneratedPlain() {
  const s = useBus();
  const audience = QUESTIONS[0].options.find((o) => o.id === s.answers.audience);
  const activity = QUESTIONS[1].options.find((o) => o.id === s.answers.activity);
  const social = QUESTIONS[2].options.find((o) => o.id === s.answers.social);
  const record = QUESTIONS[3].options.find((o) => o.id === s.answers.record);
  const scope = QUESTIONS[4].options.find((o) => o.id === s.answers.scope);
  const name = "campus-study";

  const reqs = ["mobile-app-template", "social-feed-reqs"];
  if (s.answers.audience === "uni" || s.answers.audience === "both") reqs.push("edu-email-auth-reqs");
  if (s.answers.record === "lms" || s.answers.record === "all") reqs.push("lms-sync-reqs");
  if (s.answers.record === "timer" || s.answers.record === "all") reqs.push("pomodoro-timer-reqs");
  if (s.answers.social === "challenges" || s.answers.social === "leaderboards") reqs.push("cohort-scoring-reqs");

  const defLines = [
    "- :App: is the mobile application being generated.",
    `- :User: is a ${audience?.label || "student"} authenticated with ${audience?.sub || "a verified email"}.`,
    `- :Activity: is a logged piece of school work (${activity?.label || "school work"}).`,
    "- :Feed: is the social timeline of :Activity: posts visible to a :User:'s graph.",
    "- :Kudos: is a one-tap appreciation reaction on an :Activity:.",
  ];
  if (s.answers.social === "challenges") defLines.push("- :Challenge: is a time-boxed academic competition within a school cohort.");
  if (s.answers.social === "leaderboards") defLines.push("- :Leaderboard: is the weekly ranking of :Users: within a school.");
  if (s.answers.social === "streaks") defLines.push("- :Streak: is the count of consecutive days a :User: has logged an :Activity:.");

  const implLines = [
    "- :App: targets iOS and Android via a shared mobile build.",
    `- :App: stores :Activity:, :User:, and social graph in postgres with row-level security scoped to ${scope?.label || "the social graph"}.`,
    `- :App: records :Activity: via "${record?.label || "manual entry"}".`,
  ];
  if (s.answers.audience === "uni" || s.answers.audience === "both") implLines.push("- :App: gates signup behind a verified .edu email so the network stays student-only.");
  if (s.answers.record === "lms" || s.answers.record === "all") implLines.push("- :App: syncs :Activity: from Canvas, Moodle, and Google Classroom.");
  if (s.answers.record === "timer" || s.answers.record === "all") implLines.push("- :App: runs a live pomodoro timer during a study session and logs the focused duration.");

  const testLines = [
    "- unit tests cover :Activity: parsing, :Streak: math, and :Kudos: counting.",
    "- integration tests cover the auth → log → post → react loop end-to-end.",
    "- e2e tests cover onboarding with a verified email on a clean device.",
  ];

  const funcLines = [
    `- :User: should sign up with ${audience?.sub || "a verified identity"} only.`,
    `- :User: should log :Activity: via "${record?.label || "the chosen method"}".`,
    `- :App: should post :Activity: to :Feed: scoped to "${scope?.label || "the chosen audience"}".`,
    "- :User: should give :Kudos: and comment on a classmate's :Activity:.",
  ];
  if (s.answers.social === "challenges") funcLines.push("- :App: should run weekly :Challenge: scoped to a school cohort and resolve standings every Sunday.");
  if (s.answers.social === "leaderboards") funcLines.push("- :App: should compute :Leaderboard: weekly and surface a :User:'s rank on their profile.");
  if (s.answers.social === "streaks") funcLines.push("- :App: should push a notification to :User: when their :Streak: is at risk of breaking.");
  funcLines.push("- :App: should send push notifications when a classmate posts and at weekly social resets.");

  // build full plain text
  const fullText = useMemo(() => {
    const importsBlock = reqs.map((r) => "  - " + r).join("\n");
    return [
      "---",
      "description: '" + (s.prompt || "strava for school work").replace(/'/g, "\\'") + "'",
      "import:",
      importsBlock,
      "---",
      "",
      "***definitions***",
      "",
      defLines.join("\n\n"),
      "",
      "***implementation reqs***",
      "",
      implLines.join("\n\n"),
      "",
      "***test reqs***",
      "",
      testLines.join("\n\n"),
      "",
      "***functional specs***",
      "",
      funcLines.join("\n\n"),
      "",
    ].join("\n");
  }, [s.prompt, s.answers]);

  // typewriter — slowed down 50% (32ms tick)
  const [shown, setShown] = useState(0);
  const preRef = useRef(null);
  useEffect(() => {
    setShown(0);
    bus.set({ plainReady: false });
    const total = fullText.length;
    const step = Math.max(3, Math.ceil(total / 280));
    const id = setInterval(() => {
      setShown((v) => {
        const next = v + step;
        if (next >= total) { clearInterval(id); return total; }
        return next;
      });
    }, 32);
    return () => clearInterval(id);
  }, [fullText]);

  const visible = fullText.slice(0, shown);
  const isDone = shown >= fullText.length;

  // auto-scroll the pre to follow the typing cursor
  useEffect(() => {
    const el = preRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [shown]);

  // mark ready exactly once after the typewriter finishes
  useEffect(() => {
    if (isDone) bus.set({ plainReady: true });
  }, [isDone]);

  const [edited, setEdited] = useState(null);
  useEffect(() => { setEdited(null); }, [fullText]);
  const editorValue = edited ?? fullText;

  const taRef = useRef(null);
  const [selectedText, setSelectedText] = useState("");

  const checkSelection = () => {
    const ta = taRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    if (start === end) { setSelectedText(""); return; }
    setSelectedText(editorValue.slice(start, end).trim());
  };

  const addToChat = () => {
    if (!selectedText) return;
    bus.set({ followupText: selectedText, followupSeed: Date.now() });
    setSelectedText("");
    setTimeout(() => {
      const wrap = document.querySelector(".followup-wrap-outer");
      wrap?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 80);
  };

  const openProject = () => {
    window.location.href = "ide.html";
  };

  return (
    <div className="codecard fadein">
      <div className="file" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>{name}.plain</span>
        <div className="codecard-actions">
          <span style={{ color: "var(--accent)" }}>{isDone ? "● ready · editable" : "● writing…"}</span>
          {isDone && (
            <button type="button" className="btn-open-project" onClick={openProject} aria-label="open project in VS Code">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6"></path><path d="M10 14L21 3"></path><path d="M21 14v7H3V3h7"></path></svg>
              <span>open project</span>
            </button>
          )}
        </div>
      </div>
      {isDone ? (
        <div className="editor-shell">
          {selectedText && (
            <button type="button" className="add-to-chat-pop" onClick={addToChat} aria-label="add selection to chat">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5"></path><path d="M5 12l7-7 7 7"></path></svg>
              <span>add to chat</span>
            </button>
          )}
          <textarea
            ref={taRef}
            className="plain-editor"
            value={editorValue}
            onChange={(e) => { setEdited(e.target.value); checkSelection(); }}
            onMouseUp={checkSelection}
            onKeyUp={checkSelection}
            onBlur={() => setTimeout(() => setSelectedText(""), 120)}
            spellCheck={false} />
        </div>
      ) : (
        <>
          <pre
            ref={preRef}
            onClick={() => setShown(fullText.length)}>
            {highlightPlain(visible)}
            <span className="plain-cursor"></span>
          </pre>
          <button
            type="button"
            className="skip-hint"
            onClick={(e) => { e.stopPropagation(); setShown(fullText.length); }}
            aria-label="stop generating">
            <span className="skip-dot" aria-hidden="true"></span>
            <span>wait to edit · click to stop generating</span>
          </button>
        </>
      )}
    </div>);
}

/* very small inline highlighter for .plain syntax */
function highlightPlain(text) {
  // split on newlines, color sections / markdown links / strings
  const out = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (/^\*\*\*.*\*\*\*$/.test(line.trim())) {
      out.push(<span key={i} className="tok-acc">{line}</span>);
    } else if (/^---$/.test(line.trim())) {
      out.push(<span key={i} style={{ color: "#7a7a7a" }}>{line}</span>);
    } else if (/^description:/.test(line)) {
      const m = line.match(/^(description:\s*)(.*)$/);
      out.push(
        <React.Fragment key={i}>
          <span style={{ color: "#CACACA" }}>{m[1]}</span>
          <span className="tok-str">{m[2]}</span>
        </React.Fragment>
      );
    } else if (/^import:|^\s*-\s/.test(line)) {
      // import items get the mint color
      if (/^\s*-\s/.test(line)) {
        const m = line.match(/^(\s*-\s)(.*)$/);
        // if the rest is a module ref (no spaces), color as mint
        if (m && /^[a-z0-9-]+$/i.test(m[2].trim())) {
          out.push(
            <React.Fragment key={i}>
              <span style={{ color: "#CACACA" }}>{m[1]}</span>
              <span className="tok-mint">{m[2]}</span>
            </React.Fragment>
          );
        } else {
          out.push(<span key={i}>{line}</span>);
        }
      } else {
        out.push(<span key={i} style={{ color: "#CACACA" }}>{line}</span>);
      }
    } else {
      out.push(<span key={i}>{line}</span>);
    }
    if (i < lines.length - 1) out.push("\n");
  });
  return out;
}

function GeneratedCode() {
  const s = useBus();
  const lang = stackToLang(s.answers.stack);
  const name = deriveName(s.prompt);
  const ext = { py: "py", ts: "ts", go: "go", rs: "rs" }[s.answers.stack] || "py";

  return (
    <div className="codecard fadein">
      <div className="file" style={{ display: "flex", justifyContent: "space-between" }}>
        <span>{name}.{ext}</span>
        <span style={{ color: "var(--accent)" }}>● 12 tests passing</span>
      </div>
      <pre><CodeForStack stack={s.answers.stack} name={name} kind={s.answers.kind} auth={s.answers.auth} /></pre>
    </div>);

}

function CodeForStack({ stack, name, kind, auth }) {
  if (stack === "ts") {
    return (
      <>
{`  `}<span className="tok-key">import</span>{` { `}<span className="tok-fn">loadCreds</span>{`, `}<span className="tok-fn">Client</span>{` } `}<span className="tok-key">from</span>{` `}<span className="tok-str">"./client"</span>{`;

  `}<span className="tok-key">export async function</span>{` `}<span className="tok-fn">main</span>{`(argv: `}<span className="tok-mint">string</span>{`[]) {`}{`
    `}<span className="tok-key">const</span>{` creds = `}<span className="tok-key">await</span>{` `}<span className="tok-fn">loadCreds</span>{`(argv[`}<span className="tok-num">0</span>{`]);
    `}<span className="tok-key">const</span>{` client = `}<span className="tok-key">new</span>{` `}<span className="tok-fn">Client</span>{`(creds);

    `}<span className="tok-key">const</span>{` items = `}<span className="tok-key">await</span>{` client.`}<span className="tok-fn">list</span>{`();
    `}<span className="tok-key">for</span>{` (`}<span className="tok-key">const</span>{` it `}<span className="tok-key">of</span>{` items) {`}{`
      console.`}<span className="tok-fn">log</span>{`(`}<span className="tok-str">{"`${it.name} <${it.email}>`"}</span>{`);
    }
  }

  `}<span className="tok-fn">main</span>{`(process.argv.`}<span className="tok-fn">slice</span>{`(`}<span className="tok-num">2</span>{`)).`}<span className="tok-fn">catch</span>{`((e) => {`}{`
    console.`}<span className="tok-fn">error</span>{`(e); process.`}<span className="tok-fn">exit</span>{`(`}<span className="tok-num">1</span>{`);
  });
`}
      </>);

  }
  if (stack === "go") {
    return (
      <>
{`  `}<span className="tok-key">package</span>{` main

  `}<span className="tok-key">import</span>{` (
      `}<span className="tok-str">"fmt"</span>{`
      `}<span className="tok-str">"os"</span>{`
  )

  `}<span className="tok-key">func</span>{` `}<span className="tok-fn">main</span>{`() {`}{`
      creds, err := `}<span className="tok-fn">loadCreds</span>{`(os.Args[`}<span className="tok-num">1</span>{`])
      `}<span className="tok-key">if</span>{` err != `}<span className="tok-key">nil</span>{` { fmt.`}<span className="tok-fn">Println</span>{`(err); os.`}<span className="tok-fn">Exit</span>{`(`}<span className="tok-num">1</span>{`) }

      client := `}<span className="tok-fn">NewClient</span>{`(creds)
      items, _ := client.`}<span className="tok-fn">List</span>{`()
      `}<span className="tok-key">for</span>{` _, it := `}<span className="tok-key">range</span>{` items {`}{`
          fmt.`}<span className="tok-fn">Printf</span>{`(`}<span className="tok-str">{`"%s <%s>\\n"`}</span>{`, it.Name, it.Email)
      }
  }
`}
      </>);

  }
  if (stack === "rs") {
    return (
      <>
{`  `}<span className="tok-key">use</span>{` anyhow::Result;
  `}<span className="tok-key">use</span>{` `}<span className="tok-fn">{name.replace(/-/g, "_")}</span>{`::{Client, load_creds};

  `}<span className="tok-key">fn</span>{` `}<span className="tok-fn">main</span>{`() -> Result<()> {`}{`
      `}<span className="tok-key">let</span>{` args: Vec<String> = std::env::`}<span className="tok-fn">args</span>{`().`}<span className="tok-fn">collect</span>{`();
      `}<span className="tok-key">let</span>{` creds = `}<span className="tok-fn">load_creds</span>{`(&args[`}<span className="tok-num">1</span>{`])?;
      `}<span className="tok-key">let</span>{` client = Client::`}<span className="tok-fn">new</span>{`(creds);

      `}<span className="tok-key">for</span>{` u `}<span className="tok-key">in</span>{` client.`}<span className="tok-fn">list</span>{`()? {`}{`
          `}<span className="tok-fn">println!</span>{`(`}<span className="tok-str">{`"{} <{}>"`}</span>{`, u.name, u.email);
      }
      Ok(())
  }
`}
      </>);

  }
  // default: python
  return (
    <>
{`  `}<span className="tok-key">import</span>{` argparse, json
  `}<span className="tok-key">from</span>{` client `}<span className="tok-key">import</span>{` `}<span className="tok-fn">Client</span>{`, `}<span className="tok-fn">load_credentials</span>{`


  `}<span className="tok-key">def</span>{` `}<span className="tok-fn">main</span>{`(args=None):
      creds = `}<span className="tok-fn">load_credentials</span>{`(args.creds)
      client = `}<span className="tok-fn">Client</span>{`(
          api_key=creds[`}<span className="tok-str">"api_key"</span>{`],
          token=creds.`}<span className="tok-fn">get</span>{`(`}<span className="tok-str">"token"</span>{`),
      )

      `}<span className="tok-com"># Fetch resources and print them</span>{`
      items = client.`}<span className="tok-fn">list</span>{`()
      `}<span className="tok-key">for</span>{` u `}<span className="tok-key">in</span>{` items:
          `}<span className="tok-fn">print</span>{`(`}<span className="tok-str">{`f"{u.full_name} <{u.email}>"`}</span>{`)


  `}<span className="tok-key">if</span>{` __name__ == `}<span className="tok-str">"__main__"</span>{`:
      p = argparse.`}<span className="tok-fn">ArgumentParser</span>{`()
      p.`}<span className="tok-fn">add_argument</span>{`(`}<span className="tok-str">"creds"</span>{`)
      `}<span className="tok-fn">main</span>{`(p.`}<span className="tok-fn">parse_args</span>{`())
`}
    </>);

}

/* ───────── StreamReaction — AI reacting to user's prompt before questions ───────── */
function StreamReaction() {
  const s = useBus();
  const fullText = useMemo(() => {
    return `love it — a strava-style social loop built for students, but for school work instead of workouts. kudos as the lightweight nudge that keeps classmates accountable. peer pressure for studying is a sticky loop. let's lock in the fundamentals first ↓`;
  }, []);

  // when already past streaming, skip animation and show full text
  const isQna = s.phase === "qna";
  const [shown, setShown] = useState(isQna ? fullText.length : 0);

  useEffect(() => {
    if (isQna) { setShown(fullText.length); return; }
    setShown(0);
    const step = Math.max(2, Math.ceil(fullText.length / 140));
    const id = setInterval(() => {
      setShown((v) => {
        const next = v + step;
        if (next >= fullText.length) {
          clearInterval(id);
          setTimeout(() => bus.set({ phase: "qna" }), 600);
          return fullText.length;
        }
        return next;
      });
    }, 44);
    return () => clearInterval(id);
  }, [fullText, isQna]);

  const isDone = shown >= fullText.length;

  return (
    <div className="stream-wrap fadein" role="status" aria-live="polite">
      <div className="stream-text">
        {fullText.slice(0, shown)}
        {!isDone && <span className="plain-cursor"></span>}
      </div>
    </div>);
}

/* ───────── DescribeStep — after last question, ask for a full app description ─────────
   Streams a prompt (centered, like the initial stream) then reveals a text field.
   On submit → kicks off generation.
*/
function DescribeStep() {
  const s = useBus();
  const [draft, setDraft] = useState("");

  const fullText = useMemo(() => {
    return `foundation set. now the meat — what's the daily loop, who's the exact user, what makes this different from a generic study app. drop your description below.`;
  }, []);

  const [shown, setShown] = useState(0);
  const [inputReady, setInputReady] = useState(false);

  useEffect(() => {
    setShown(0);
    setInputReady(false);
    const step = Math.max(2, Math.ceil(fullText.length / 140));
    const id = setInterval(() => {
      setShown((v) => {
        const next = v + step;
        if (next >= fullText.length) {
          clearInterval(id);
          setTimeout(() => setInputReady(true), 600);
          return fullText.length;
        }
        return next;
      });
    }, 44);
    return () => clearInterval(id);
  }, [fullText]);

  const isStreamDone = shown >= fullText.length;

  const submit = () => {
    const v = draft.trim();
    if (!v) return;
    bus.set({ phase: "generating", prompt: s.prompt + " — " + v });
    setDraft("");
    setTimeout(() => bus.set({ phase: "done" }), 2200);
    setTimeout(() => {
      document.getElementById("demoRoot")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  };

  return (
    <>
      <div className="stream-wrap fadein" role="status" aria-live="polite">
        <div className="stream-text">
          {fullText.slice(0, shown)}
          {!isStreamDone && <span className="plain-cursor"></span>}
        </div>
      </div>
      {inputReady && (
        <div className="prompt-wrap fadein" style={{ margin: "8px auto 0" }}>
          <PromptInput
            value={draft}
            onValueChange={setDraft}
            onSubmit={submit}
            placeholder="describe your app in detail — features, users, workflows, edge cases…" />
        </div>
      )}
    </>);
}

/* ───────── QuestionsCard — claude-style numbered list, lives below hero ───────── */
function QuestionsCard() {
  const s = useBus();
  const [customDraft, setCustomDraft] = useState("");
  const customRef = useRef(null);

  // reset draft when step changes
  useEffect(() => {setCustomDraft("");}, [s.stepIdx, s.phase]);

  if (s.phase === "streaming") return <StreamReaction />;
  if (s.phase === "describing") return <DescribeStep />;
  if (s.phase !== "qna") return null;
  // continue below: render StreamReaction (done state) above the questions

  const step = QUESTIONS[s.stepIdx];
  const total = QUESTIONS.length;
  const isLast = s.stepIdx === total - 1;
  const selected = s.answers[step.id];

  const advance = () => {
    if (isLast) {
      bus.set({ phase: "describing" });
    } else {
      bus.set({ stepIdx: s.stepIdx + 1 });
    }
  };

  const choose = (optId) => {
    bus.set({ answers: { ...s.answers, [step.id]: optId } });
    setTimeout(advance, 180);
  };

  const submitCustom = () => {
    const v = customDraft.trim();
    if (!v) return;
    bus.set({ answers: { ...s.answers, [step.id]: "custom:" + v } });
    setTimeout(advance, 180);
  };

  const skip = () => advance();
  const prev = () => {if (s.stepIdx > 0) bus.set({ stepIdx: s.stepIdx - 1 });};
  const nextPager = () => {if (!isLast) bus.set({ stepIdx: s.stepIdx + 1 });};
  const close = () => bus.set({ phase: "idle", answers: {}, stepIdx: 0 });

  return (
    <>
    <StreamReaction />
    <div className="qcard" role="dialog" aria-labelledby="qtitle">
      <div className="qcard-head">
        <div className="qcard-title" id="qtitle">{step.title}</div>
        <div className="qcard-tools">
          <button className="qiconbtn" onClick={prev} disabled={s.stepIdx === 0} aria-label="previous question">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"></path></svg>
          </button>
          <span className="pager">{s.stepIdx + 1} of {total}</span>
          <button className="qiconbtn" onClick={nextPager} disabled={isLast} aria-label="next question">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6"></path></svg>
          </button>
          <button className="qiconbtn" onClick={close} aria-label="close" style={{ marginLeft: 6 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12"></path></svg>
          </button>
        </div>
      </div>

      <div className="qlist">
        {step.options.map((o, i) =>
        <button
          key={o.id}
          className={"qrow" + (selected === o.id ? " sel" : "")}
          onClick={() => choose(o.id)}
          type="button">
          
            <span className="qnum">{i + 1}</span>
            <span className="qtext">
              {o.label}
              {o.sub && <span className="qsub">{o.sub}</span>}
            </span>
            <span className="qarrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>
            </span>
          </button>
        )}

        <div className="qcustom">
          <span className="qnum" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
          </span>
          <input
            ref={customRef}
            type="text"
            placeholder="Something else"
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {e.preventDefault();submitCustom();}
            }} />
          
          <button className="skip" onClick={customDraft.trim() ? submitCustom : skip} type="button">
            {customDraft.trim() ? "Send" : "Skip"}
          </button>
        </div>
      </div>
    </div>
    </>);

}

/* ───────── Roadmap — fixed progress bar shown during the flow ───────── */
function Roadmap() {
  const s = useBus();
  const inFlow = s.phase !== "idle";

  useEffect(() => {
    document.body.classList.toggle("in-flow", inFlow);
  }, [inFlow]);

  if (!inFlow) return null;

  const stages = [
    { id: "prompt", label: "idea" },
    { id: "qna", label: "foundations" },
    { id: "describe", label: "describe" },
    { id: "gen", label: "generate" },
    { id: "done", label: "ready" },
  ];

  const stateFor = (id) => {
    const p = s.phase;
    if (id === "prompt") return "done";
    if (id === "qna") {
      if (p === "streaming" || p === "qna") return "active";
      return "done";
    }
    if (id === "describe") {
      if (p === "describing") return "active";
      if (p === "generating" || p === "done") return "done";
      return "pending";
    }
    if (id === "gen") {
      if (p === "generating") return "active";
      if (p === "done") return "done";
      return "pending";
    }
    if (id === "done") {
      if (p === "done") return "active";
      return "pending";
    }
    return "pending";
  };

  const qnaSub = (s.phase === "qna" || s.phase === "streaming") ? `${Math.min(s.stepIdx + 1, QUESTIONS.length)}/${QUESTIONS.length}` : null;

  return (
    <div className="roadmap" role="status" aria-label="progress">
      <div className="roadmap-inner">
        {stages.map((st, i) => {
          const cls = stateFor(st.id);
          return (
            <React.Fragment key={st.id}>
              <span className={`rm-step ${cls}`}>
                <span className="rm-dot" aria-hidden="true"></span>
                <span>{st.label}</span>
                {st.id === "qna" && qnaSub && <span className="rm-sub">{qnaSub}</span>}
              </span>
              {i < stages.length - 1 && <span className="rm-sep" aria-hidden="true">→</span>}
            </React.Fragment>
          );
        })}
      </div>
    </div>);
}

/* ───────── mount roots ───────── */
const promptHost = document.getElementById("promptRoot");
const questionsHost = document.getElementById("questionsRoot");
const demoHost = document.getElementById("demoRoot");
const followupHost = document.getElementById("followupRoot");
const roadmapHost = document.getElementById("roadmapRoot");
ReactDOM.createRoot(promptHost).render(<PromptCard />);
ReactDOM.createRoot(questionsHost).render(<QuestionsCard />);
ReactDOM.createRoot(demoHost).render(<DemoCard />);
if (followupHost) ReactDOM.createRoot(followupHost).render(<FollowUpPrompt />);
if (roadmapHost) ReactDOM.createRoot(roadmapHost).render(<Roadmap />);