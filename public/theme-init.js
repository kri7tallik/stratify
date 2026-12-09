// Apply the saved theme before first paint (no light/dark flash).
      (function () {
        var t = "dark";
        try {
          var s = (JSON.parse(localStorage.getItem("stratify.state") || "{}").state) || {};
          t = s.theme || "system";
          if (t === "system") t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        } catch (e) {}
        document.documentElement.dataset.theme = t;
      })();
