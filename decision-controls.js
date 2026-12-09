// Keep the original selects, keyboard controls and model change handlers.
// Pointer users get a bounded list in the document flow, with wrapping labels.
const CellarControls = (() => {
  let active = null,
    touch = null;
  function hide(restore = false) {
    if (!active) return;
    const { select, box } = active;
    active = null;
    box.remove();
    select.removeAttribute("aria-controls");
    if (restore && select.isConnected) select.focus({ preventScroll: true });
  }
  function toggle(select) {
    const same = active?.select === select;
    hide();
    if (same) return;
    const box = document.createElement("div");
    box.id = "inlineOptions";
    box.className = "inlineOptions";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Choose an option");
    const list = document.createElement("div");
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close choices";
    close.onclick = () => hide(true);
    box.append(close, list);
    let group = null;
    for (const option of select.options) {
      if (option.hidden) continue;
      const parent = option.parentElement;
      if (parent.tagName === "OPTGROUP" && parent !== group) {
        group = parent;
        const title = document.createElement("strong");
        title.textContent = parent.label;
        list.append(title);
      }
      const item = document.createElement("button");
      item.type = "button";
      item.disabled = option.disabled || parent.disabled;
      item.textContent = (option.selected ? "✓ " : "") + option.label;
      item.setAttribute("aria-pressed", String(option.selected));
      item.onclick = () => {
        const changed = select.selectedIndex !== option.index;
        hide(true);
        if (!changed) return;
        select.selectedIndex = option.index;
        for (const type of ["input", "change"])
          select.dispatchEvent(new Event(type, { bubbles: true }));
      };
      list.append(item);
    }
    (select.closest("label") || select).after(box);
    select.setAttribute("aria-controls", box.id);
    active = { select, box };
    const current = list.querySelector("[aria-pressed=true]");
    if (current) list.scrollTop = current.offsetTop - list.clientHeight / 2;
    select.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  const picker = (e) =>
    e.target.closest("select:not(:disabled):not([multiple])");
  document.addEventListener(
    "mousedown",
    (e) => {
      if (e.button !== 0) return;
      const s = picker(e);
      if (s) {
        e.preventDefault();
        toggle(s);
      }
    },
    true,
  );
  document.addEventListener(
    "touchstart",
    (e) => {
      const point = e.touches[0];
      touch =
        e.touches.length === 1 && picker(e)
          ? [point.clientX, point.clientY]
          : null;
    },
    { passive: true, capture: true },
  );
  document.addEventListener(
    "touchend",
    (e) => {
      const s = picker(e),
        p = e.changedTouches[0];
      if (
        touch &&
        s &&
        e.cancelable &&
        Math.hypot(p.clientX - touch[0], p.clientY - touch[1]) < 10
      ) {
        e.preventDefault();
        toggle(s);
      }
      touch = null;
    },
    { passive: false, capture: true },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (!active) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        hide(true);
      } else if (e.target === active.select && e.key !== "Tab") hide();
    },
    true,
  );
  // Wait for the click before collapsing. Moving the page on mousedown
  // can otherwise move the intended button out from under the pointer.
  document.addEventListener(
    "click",
    (e) => {
      if (active && !picker(e) && !active.box.contains(e.target)) hide();
    },
    true,
  );
  document.addEventListener("keyup", (e) => {
    if (
      e.key === "Tab" &&
      active &&
      e.target !== active.select &&
      !active.box.contains(e.target)
    )
      hide();
  });
  document.addEventListener("close", () => hide(), true);
  const bar = (label, exit = false) =>
    '<div class="dialogBar">' +
    (exit ? '<a href="index.html#lab">← Exit to portfolio</a>' : "") +
    '<button type="button" class="dialogExit" aria-label="' +
    label +
    '">×</button></div>';
  document.addEventListener("click", (e) => {
    const close = e.target.closest(".dialogExit");
    if (close) close.closest("dialog").close();
  });
  return { bar };
})();
