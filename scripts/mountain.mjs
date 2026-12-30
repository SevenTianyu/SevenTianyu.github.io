import { writeFile } from 'node:fs/promises';

// From base to summit, points at each index correspond across adjacent contours.
const outlines = [
  [[24,193],[39,147],[84,128],[130,91],[175,74],[223,36],[271,19],[328,24],[365,51],[404,78],[417,124],[389,174],[348,186],[303,220],[248,224],[203,252],[142,244],[83,257],[44,225]],
  [[96,182],[119,151],[151,134],[181,111],[208,82],[238,62],[263,45],[314,52],[350,71],[375,98],[369,135],[345,159],[309,160],[283,183],[246,181],[209,206],[172,200],[138,221],[109,214]],
  [[175,151],[185,139],[206,121],[222,103],[234,86],[244,73],[271,60],[301,63],[330,80],[343,104],[335,126],[320,134],[297,133],[273,153],[240,148],[222,165],[203,166],[183,171],[171,166]],
  [[246,103],[254,95],[257,88],[265,82],[272,79],[278,77],[288,76],[300,81],[310,86],[316,98],[313,110],[304,117],[294,119],[282,120],[272,117],[263,117],[254,120],[246,116],[244,110]],
  [[271,97],[274,94],[276,91],[278,90],[281,88],[284,88],[287,88],[291,89],[295,92],[298,96],[298,101],[296,104],[292,106],[286,108],[283,108],[280,107],[276,105],[273,104],[271,101]]
];
const steps = [5, 4, 3, 2];
const trail = 'M10 242 C39 237 40 198 75 195 S125 212 146 185 S129 153 174 143 C215 134 219 191 257 168 S233 104 285 98';

// Use tenths of a canvas unit to round Bézier control points consistently at ties.
function interpolate(outer, inner, t) {
  return outer.map((point, k) => point.map((value, axis) =>
    Math.round(10 * (value + (inner[k][axis] - value) * t))
  ));
}

function pair(point) {
  return point.map(value => (value / 10).toFixed(1)).join(' ');
}

// Each segment of the closed Catmull-Rom curve runs from B to C.
function curve(points) {
  const count = points.length;
  const segments = points.map((b, k) => {
    const a = points[(k + count - 1) % count];
    const c = points[(k + 1) % count];
    const d = points[(k + 2) % count];
    const first = b.map((value, axis) => Math.round(value + (c[axis] - a[axis]) / 6));
    const second = c.map((value, axis) => Math.round(value - (d[axis] - b[axis]) / 6));
    return `C${pair(first)} ${pair(second)} ${pair(c)}`;
  });
  return `M${pair(points[0])} ${segments.join(' ')} Z`;
}

function contour(points, opacity) {
  return `    <path opacity="${opacity}" d="${curve(points)}"/>`;
}

const contours = [];
for (const [j, n] of steps.entries()) {
  for (let i = 0; i < n; i++) {
    const points = interpolate(outlines[j], outlines[j + 1], i / n);
    // Compute 0.32 + 0.08j + 0.17t with a single division at the end.
    const opacity = i === 0 && j > 0 ? 0.92 : ((32 + 8 * j) * n + 17 * i) / (100 * n);
    contours.push(contour(points, opacity));
  }
}
const peak = outlines.at(-1);
contours.push(contour(interpolate(peak, peak, 0), 1));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 446 277" fill="none">
  <g class="contours" stroke="#2f537b" stroke-width="1.4">
${contours.join('\n')}
  </g>
  <g stroke-linecap="round">
    <path d="${trail}" stroke="#fcfbf6" stroke-width="6.6"/>
    <path class="trail" d="${trail}" stroke="#cf4a27" stroke-width="2.55" stroke-dasharray="4.5 5.5"/>
  </g>
  <g fill="#fcfbf6" stroke="#cf4a27" stroke-width="2.3">
    <circle cx="10" cy="242" r="4.5"/>
    <circle cx="146" cy="185" r="4.3"/>
    <circle cx="257" cy="168" r="4.3"/>
  </g>
  <circle class="halo" cx="285" cy="98" r="17" stroke="#df5e35" stroke-width="1.5" opacity="0.8"/>
  <circle cx="285" cy="98" r="6.5" fill="#d94b23" stroke="#fffdf2" stroke-width="2"/>
</svg>
`;

await writeFile(new URL('../_includes/mountain.svg', import.meta.url), svg);
