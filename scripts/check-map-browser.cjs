// Runs the real bundled Leaflet page in a local headless Chromium browser.
// Run with: node --require ./tests/register-typescript.cjs scripts/check-map-browser.cjs
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { mapDocument } = require("../src/open-map-document.ts");
const { DEFAULT_TILE_URL, OSM_ATTRIBUTION } = require("../src/map-model.ts");
const root = path.resolve(__dirname, "..");
const target = path.join(root, ".expo");
fs.mkdirSync(target, { recursive: true });
const browser = process.env.MAP_CHECK_BROWSER || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/chromium", "/usr/bin/google-chrome",
].find(candidate => fs.existsSync(candidate));
if (!browser) throw new Error("Set MAP_CHECK_BROWSER to a Chromium browser executable.");

let html = mapDocument({ center: { latitude: 6.9271, longitude: 79.8612 }, zoom: 16, tileUrl: DEFAULT_TILE_URL, attribution: OSM_ATTRIBUTION });
html = html.replace("<script>", "<script>window.mapCheckEvents=[];window.mapCheckErrors=[];window.addEventListener('error',function(e){window.mapCheckErrors.push(e.message)});window.ReactNativeWebView={postMessage:function(s){window.mapCheckEvents.push(JSON.parse(s))}};</script><script>");
html = html.replace("</body>", `<script>
var checks=[];
function check(value,label){if(!value)throw new Error(label);checks.push(label)}
function finish(error){var result=document.createElement('pre');result.id='browser-check-result';result.style.display='none';result.textContent=JSON.stringify({ok:!error,checks:checks,error:error&&error.message,scriptErrors:window.mapCheckErrors,loadedTiles:Array.from(document.querySelectorAll('.leaflet-tile')).filter(function(image){return image.complete&&image.naturalWidth>0}).length});document.body.appendChild(result)}
try{
check(window.mapCheckEvents.some(function(e){return e.type==='ready'}),'bridge ready');
var bus={id:'bus',coordinate:{latitude:6.9271,longitude:79.8612},title:'School bus',kind:'bus',animationDuration:1200};
var pickup={id:'pickup',coordinate:{latitude:6.9275,longitude:79.8616},title:'Parent',label:'Asha\\nNimal',color:'#ef8965'};
var nursery={id:'nursery',coordinate:{latitude:6.9265,longitude:79.8605},title:'Nursery',kind:'nursery'};
var line={id:'route',coordinates:[bus.coordinate,pickup.coordinate],color:'#208577',width:4};
window.IlamaMap.receive({type:'data',data:{markers:[bus,pickup,nursery],lines:[line]}});
check(document.querySelectorAll('.map-marker').length===3,'bus, pickup and nursery render');
check(document.querySelector('.pickup-label').textContent==='Asha\\nNimal','waiting names are visible');
check(document.querySelector('.leaflet-control-attribution').textContent.includes('OpenStreetMap'),'attribution visible');
check(document.querySelectorAll('.leaflet-overlay-pane path').length===1,'route line renders');
var originalBus=document.querySelector('.bus').parentElement, start=originalBus.style.transform;
bus=Object.assign({},bus,{coordinate:{latitude:6.9281,longitude:79.8622}});
window.IlamaMap.receive({type:'data',data:{markers:[bus,pickup,nursery],lines:[line]}});
setTimeout(function(){
try{
check(originalBus.style.transform!==start,'bus moves during animation');
check(originalBus===document.querySelector('.bus').parentElement,'bus marker reused');
}catch(error){finish(error);return}
setTimeout(function(){
try{
pickup=Object.assign({},pickup,{label:'Nimal'});
window.IlamaMap.receive({type:'data',data:{markers:[bus,pickup,nursery],lines:[line]}});
check(document.querySelector('.pickup-label').textContent==='Nimal','boarding one sibling updates label');
window.IlamaMap.receive({type:'data',data:{markers:[bus,nursery],lines:[]}});
check(!document.querySelector('.pickup-label'),'boarding all children removes pickup');
check(!document.querySelector('.leaflet-overlay-pane path'),'stopped route points disappear');
var selected={id:'selected',coordinate:{latitude:6.9275,longitude:79.8615},title:'Pickup selection',draggable:true,color:'#ef8965'};
window.IlamaMap.receive({type:'data',data:{markers:[bus,nursery,selected],lines:[]}});
check(document.querySelector('.leaflet-marker-draggable'),'selection marker is draggable');
var map=document.getElementById('map');
map.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:320,clientY:430}));
check(window.mapCheckEvents.some(function(e){return e.type==='tap'&&Number.isFinite(e.coordinate.latitude)}),'map click reports GPS');
selected=Object.assign({},selected,{label:'<img src=x onerror=alert(1)>'});
window.IlamaMap.receive({type:'data',data:{markers:[bus,nursery,selected],lines:[]}});
check(document.querySelector('.pickup-label').textContent===selected.label&&!document.querySelector('.pickup-label img'),'names rendered as text');
check(window.mapCheckErrors.length===0,'no browser script errors');
window.IlamaMap.receive({type:'data',data:{markers:[bus,pickup,nursery],lines:[line]}});
finish();
}catch(error){finish(error)}
},1400);
},400);
}catch(error){finish(error)}
</script></body>`);

const server = http.createServer((request, response) => { response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); response.end(html); });
(async () => {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const child = spawn(browser, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--window-size=430,800", "--virtual-time-budget=6000", "--dump-dom", `--screenshot=${path.join(target, "osm-map-check.png")}`, `--user-data-dir=${path.join(target, `osm-browser-profile-${process.pid}`)}`, `http://127.0.0.1:${port}/`], { windowsHide: true });
  let output = "", errors = "";
  child.stdout.on("data", data => { output += data; });
  child.stderr.on("data", data => { errors += data; });
  const timeout = setTimeout(() => child.kill(), 45000);
  try {
    const code = await new Promise((resolve, reject) => { child.on("error", reject); child.on("exit", resolve); });
    fs.writeFileSync(path.join(target, "osm-browser-dom.html"), output);
    const match = output.match(/<pre id="browser-check-result"[^>]*>([\s\S]*?)<\/pre>/);
    if (!match) throw new Error(`No browser result; exit ${code}. ${errors.slice(-1800)}`);
    const result = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } finally { clearTimeout(timeout); server.close(); }
})().catch(error => { console.error(error.message); server.close(); process.exitCode = 1; });
