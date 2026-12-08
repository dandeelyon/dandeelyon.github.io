(() => {
  const slides = [
    [
      "decision-view.jpg",
      "decision.html",
      "Play Synthetic Cellars",
      "Take the corner office for 18 months. Can you keep the winery profitable and the board on your side?",
    ],
    [
      "workbench-view.jpg",
      "workbench.html",
      "Machine Learning Workbench",
      "Tune ridge and kernel models. Test predictions on formulations withheld from training.",
    ],
    [
      "smoke-view.jpg",
      "smoke.html",
      "Smoke Sensory",
      "Rotate the sensory space and test paired differences using reviewed panel summaries.",
    ],
    [
      "campaign-view.jpg",
      "campaign.html",
      "Territory Intelligence Lab",
      "Place a sales team, sequence visits and measure the opportunity left outside the budget.",
    ],
    [
      "thesis.png",
      "predict.html",
      "Computational science",
      "Original 2016 thesis figure. These historical fit scores were calculated on training observations.",
    ],
    [
      "architecture.svg",
      "index.html#p46",
      "Product engineering",
      "OenoBI integration architecture reconstructed from the application source.",
    ],
    [
      "missouri.jpg",
      "index.html#p49",
      "Research infrastructure",
      'University of Missouri pilot facility. Scott & Shannon Schaefer, Schaefer Photography · <a href="https://missouriwine.org/news/dive-deeper-gwi">Missouri Wines</a>',
    ],
  ];
  let i = 0,
    timer;
  const get = (k) => document.getElementById(k);
  function show() {
    let [src, url, title, desc] = slides[i];
    get("art").src = src;
    get("art").alt = title + " · " + desc.split("<")[0];
    get("art").style.objectFit = src === "missouri.jpg" ? "cover" : "contain";
    get("art").style.background = src === "thesis.png" ? "white" : "#172b38";
    get("slide").href = url;
    get("caption").innerHTML =
      '<a href="' + url + '">' + title + " →</a><br>" + desc;
    get("position").textContent = i + 1 + " / " + slides.length;
  }
  function step(n) {
    i = (i + n + slides.length) % slides.length;
    show();
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    get("play").textContent = "Play reel";
  }
  get("next").onclick = () => {
    stop();
    step(1);
  };
  get("prev").onclick = () => {
    stop();
    step(-1);
  };
  get("play").onclick = () => {
    if (timer) return stop();
    timer = setInterval(() => step(1), 6500);
    get("play").textContent = "Pause";
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  show();
})();
