// Bundle the pinned library locally; the map never downloads executable code.
const fs = require("node:fs");
const path = require("node:path");
const root = path.dirname(require.resolve("leaflet/package.json"));
const target = path.join(__dirname, "../assets/maps");
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, "leaflet.json"), JSON.stringify({
  javascript: fs.readFileSync(path.join(root, "dist/leaflet.js"), "utf8").replace(/\/\/# sourceMappingURL=.*$/m, ""),
  stylesheet: fs.readFileSync(path.join(root, "dist/leaflet.css"), "utf8"),
}));
fs.copyFileSync(path.join(root, "LICENSE"), path.join(target, "LEAFLET-LICENSE.txt"));
console.log("Bundled Leaflet JS/CSS and license in assets/maps.");
