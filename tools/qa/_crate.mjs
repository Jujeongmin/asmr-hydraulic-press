import { TAP_LEVER, open, sleep } from "./chrome.mjs";
const out = process.argv[2];
for (const [w, h] of [[390, 844], [360, 640], [320, 568], [844, 390], [568, 320]]) {
  const b = await open(9985, { width: w, height: h, scale: 1 });
  await b.go("http://127.0.0.1:8771/?ads=mock"); await sleep(1000);
  await b.js(`localStorage.clear(); localStorage.setItem("hydraulic-press-tutorial", "2")`); await b.go("http://127.0.0.1:8771/?ads=mock"); await sleep(3000);
  await b.js(`[...document.querySelectorAll("button")].find((x) => /delivery boxes|택배 상자/.test(x.textContent)).click()`); await sleep(3500);
  for (let i = 0; i < 60; i++) { if (/Delivery|택배/.test(await b.js(`document.getElementById("objName").textContent`))) break; await b.js(TAP_LEVER); await sleep(200); }
  await sleep(600);
  await b.js(`window.__seen = false; new MutationObserver(() => { if (!document.getElementById("crateAd").hidden) window.__seen = true; }).observe(document.getElementById("crateAd"), { attributes: true })`);
  await b.js(TAP_LEVER);
  for (let i = 0; i < 50 && !(await b.js("window.__seen")); i++) await sleep(100);
  await sleep(400); await b.shot(`${out}/crate-${w}x${h}.jpg`);
  console.log(w + "x" + h, "shown:", await b.js("window.__seen"), await b.js(`(() => { const r = document.getElementById("crateAd").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(","); })()`));
  b.close(); await sleep(300);
}
