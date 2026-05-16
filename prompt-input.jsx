/* PromptInput — auto-resizing dark prompt textarea with send button.
   Adapted from the shadcn prompt-input component to vanilla React + CSS.
   Exposed on window for use across babel scripts.
*/
const { useState, useEffect, useRef, useCallback } = React;

function PromptInput({ value, onValueChange, onSubmit, isLoading, placeholder, disabled, modelChip = "*codeplain · v0.4" }) {
  const taRef = useRef(null);
  const maxHeight = 220;

  // auto-resize
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, maxHeight) + "px";
  }, [value]);

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && value && value.trim()) onSubmit?.();
    }
  };

  const canSend = !!(value && value.trim()) && !disabled;

  return (
    <div className="panel prompt" role="group" aria-label="describe what you want to build" style={{ fontWeight: "400" }}>
      <textarea
        ref={taRef}
        value={value}
        placeholder={placeholder || "describe what you want to build in plain language…"}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={handleKey}
        rows={1}
        spellCheck={false}
        disabled={disabled}
        aria-label="prompt" />
      
      <div className="row">
        <div className="row-left">
          <span style={{ opacity: .55 }}></span>
        </div>
        <button
          type="button"
          className="send"
          onClick={onSubmit}
          disabled={!canSend}
          aria-label={isLoading ? "stop generation" : "send message"} style={{ justifyContent: "center" }}>
          
          {isLoading ?
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="1.5"></rect>
            </svg> :

          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5"></path>
              <path d="M5 12l7-7 7 7"></path>
            </svg>
          }
        </button>
      </div>
    </div>);

}

window.PromptInput = PromptInput;