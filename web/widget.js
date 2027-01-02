/* Health services helper: drop-in "Ask a question" button.
 * <script src="https://YOUR-HOST/doh-helper/widget.js" defer></script>
 * Optional attributes on the script tag:
 *   data-src="https://YOUR-HOST/doh-helper/"   page to open (defaults to this script's folder)
 *   data-lang="es"                             start in Spanish
 *   data-label="Ask a question"                button text
 * No cookies, no tracking, no third-party requests. The panel is an iframe of the static page.
 */
(function () {
  var me = document.currentScript;
  var base = (me && me.getAttribute("data-src")) || (me ? me.src.replace(/[^\/]*$/, "") : "./");
  var lang = (me && me.getAttribute("data-lang")) || ((navigator.language || "").indexOf("es") === 0 ? "es" : "en");
  var label = (me && me.getAttribute("data-label")) || (lang === "es" ? "Haga una pregunta" : "Ask a question");
  var css = ".dohw-btn{position:fixed;right:20px;bottom:20px;z-index:2147483000;background:#1C1733;color:#fff;border:2px solid #fff;border-radius:3px;padding:16px 28px;font:700 15px/1 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.2);cursor:pointer}" +
    ".dohw-btn:focus-visible{outline:3px solid #1C1733;outline-offset:2px}" +
    ".dohw-panel{position:fixed;right:20px;bottom:84px;z-index:2147483000;width:420px;max-width:calc(100vw - 24px);height:640px;max-height:calc(100vh - 110px);border:2px solid #1C1733;border-radius:3px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.25);background:#fff;display:none}" +
    ".dohw-panel.open{display:block}.dohw-panel iframe{border:0;width:100%;height:100%}" +
    "@media (max-width:520px){.dohw-panel{right:0;bottom:0;width:100vw;max-width:100vw;height:100vh;max-height:100vh;border-radius:0}.dohw-btn.open{bottom:auto;top:12px;right:12px}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  var btn = document.createElement("button");
  btn.className = "dohw-btn"; btn.type = "button"; btn.textContent = label;
  btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "dohw-panel");
  var panel = document.createElement("div");
  panel.className = "dohw-panel"; panel.id = "dohw-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", label);
  var loaded = false;
  function toggle(open) {
    if (open && !loaded) {
      var f = document.createElement("iframe");
      f.title = label; f.src = base + (base.indexOf("?") < 0 ? "?" : "&") + "embed=1&lang=" + encodeURIComponent(lang);
      f.setAttribute("referrerpolicy", "no-referrer");
      panel.appendChild(f); loaded = true;
    }
    panel.classList.toggle("open", open); btn.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? (lang === "es" ? "Cerrar" : "Close") : label;
  }
  btn.addEventListener("click", function () { toggle(!panel.classList.contains("open")); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel.classList.contains("open")) { toggle(false); btn.focus(); } });
  document.body.appendChild(panel); document.body.appendChild(btn);
})();
