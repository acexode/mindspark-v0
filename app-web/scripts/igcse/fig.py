"""A small drawing kit for IGCSE figures, so all of them look alike. Black line drawings; the app turns them light in dark mode.

    from fig import Fig                       (run with PYTHONPATH=scripts/igcse, from app-web)
    f = Fig(420, 240, "Triangle ABC with a right angle at B")          size in pixels, then the words a screen reader says
    f.poly([(60, 200), (300, 200), (60, 60)]); f.right((60, 200), (300, 200), (60, 60)); f.text(180, 220, "8 cm"); f.save("trigonometry/right-triangle")

Graphs: g = Fig.graph(x=(-4, 4), y=(-6, 10), alt="…", unit=36, ystep=2); g.curve(lambda x: x*x - 3); g.point(2, 1, "P"). Coordinates are then the graph's own.
Keep words short; never put the answer in the drawing. Say "Not to scale" with f.nts() when it is not."""
import math, os
INK, GREY, PALE = "#161B26", "#6B7280", "#D5D9E0"
FONT = 'font-family="Lexend, system-ui, sans-serif"'
esc = lambda s: str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")

class Fig:
    def __init__(self, w, h, alt):
        self.w, self.h, self.alt, self.out, self.map = w, h, alt, [], None
    def at(self, p): return self.map(p) if self.map else p
    def _path(self, pts, close, dash, fill, width, colour):
        d = "M" + "L".join(f"{n(x)} {n(y)}" for x, y in map(self.at, pts)) + ("Z" if close else "")
        self.out.append(f'<path d="{d}" fill="{fill}" stroke="{colour}" stroke-width="{width}"' + (' stroke-dasharray="6 5"' if dash else "") + "/>")
        return self
    def line(self, a, b, dash=False, width=1.75, colour=INK): return self._path([a, b], False, dash, "none", width, colour)
    def path(self, pts, dash=False, width=1.75): return self._path(pts, False, dash, "none", width, INK)
    def poly(self, pts, shade=False, dash=False): return self._path(pts, True, dash, PALE if shade else "none", 1.75, INK)
    def circle(self, c, r, shade=False):
        x, y = self.at(c); r = r * self.unit if self.map else r
        self.out.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" fill="{PALE if shade else "none"}" stroke="{INK}" stroke-width="1.75"/>'); return self
    def ellipse(self, c, rx, ry, hidden_back=False):
        """The rim of a cylinder or cone. hidden_back draws the far half dashed."""
        x, y = c
        if not hidden_back: self.out.append(f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="{n(rx)}" ry="{n(ry)}" fill="none" stroke="{INK}" stroke-width="1.75"/>')
        else:
            for sweep, dash in ((0, ""), (1, ' stroke-dasharray="6 5"')): self.out.append(f'<path d="M{n(x-rx)} {n(y)}A{n(rx)} {n(ry)} 0 0 {sweep} {n(x+rx)} {n(y)}" fill="none" stroke="{INK}" stroke-width="1.75"{dash}/>')
        return self
    def arc(self, c, r, start, end, dash=False, sector=False, shade=False):
        """Angles in degrees, anticlockwise from the right, as in maths."""
        p = lambda a: (c[0] + r * math.cos(math.radians(a)), c[1] + (1 if self.map else -1) * r * math.sin(math.radians(a)))
        k = max(8, int(abs(end - start) / 3)); pts = [p(start + (end - start) * i / k) for i in range(k + 1)]
        return self._path(([c] if sector else []) + pts, sector, dash, PALE if shade else "none", 1.75, INK)
    def angle(self, at, a, b, label="", r=24):
        """Marks the angle between the lines from `at` to a and to b, the smaller one."""
        (x, y), (ax, ay), (bx, by) = self.at(at), self.at(a), self.at(b)
        s, e = math.atan2(ay - y, ax - x), math.atan2(by - y, bx - x)
        while e - s > math.pi: e -= 2 * math.pi
        while e - s < -math.pi: e += 2 * math.pi
        pts = [(x + r * math.cos(s + (e - s) * i / 16), y + r * math.sin(s + (e - s) * i / 16)) for i in range(17)]
        self.out.append(f'<path d="M{"L".join(f"{n(p)} {n(q)}" for p, q in pts)}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
        if label: m = (s + e) / 2; self._text(x + (r + 16) * math.cos(m), y + (r + 14) * math.sin(m) + 4, label, 13, "middle")
        return self
    def right(self, at, a, b, size=10):
        (x, y), (ax, ay), (bx, by) = self.at(at), self.at(a), self.at(b)
        u = ((ax - x) / math.hypot(ax - x, ay - y) * size, (ay - y) / math.hypot(ax - x, ay - y) * size); v = ((bx - x) / math.hypot(bx - x, by - y) * size, (by - y) / math.hypot(bx - x, by - y) * size)
        self.out.append(f'<path d="M{n(x+u[0])} {n(y+u[1])}L{n(x+u[0]+v[0])} {n(y+u[1]+v[1])}L{n(x+v[0])} {n(y+v[1])}" fill="none" stroke="{INK}" stroke-width="1.4"/>'); return self
    def ticks(self, a, b, count=1):
        """Equal-length marks across the middle of a line."""
        (ax, ay), (bx, by) = self.at(a), self.at(b); L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
        for i in range(count):
            m = L / 2 + (i - (count - 1) / 2) * 5; x, y = ax + ux * m, ay + uy * m
            self.out.append(f'<path d="M{n(x-uy*5)} {n(y+ux*5)}L{n(x+uy*5)} {n(y-ux*5)}" stroke="{INK}" stroke-width="1.4"/>')
        return self
    def arrow(self, a, b, middle=False, width=1.75):
        """A line with an arrowhead at b, or halfway (vectors, parallel lines)."""
        self.line(a, b, width=width); (ax, ay), (bx, by) = self.at(a), self.at(b); t = 0.55 if middle else 1
        x, y, s = ax + (bx - ax) * t, ay + (by - ay) * t, math.atan2(by - ay, bx - ax)
        self.out.append(f'<path d="M{n(x-10*math.cos(s-.42))} {n(y-10*math.sin(s-.42))}L{n(x)} {n(y)}L{n(x-10*math.cos(s+.42))} {n(y-10*math.sin(s+.42))}" fill="none" stroke="{INK}" stroke-width="{width}"/>'); return self
    def dot(self, p):
        x, y = self.at(p); self.out.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="3" fill="{INK}"/>'); return self
    def cross(self, p, size=4):
        x, y = self.at(p); self.out.append(f'<path d="M{n(x-size)} {n(y-size)}L{n(x+size)} {n(y+size)}M{n(x-size)} {n(y+size)}L{n(x+size)} {n(y-size)}" stroke="{INK}" stroke-width="1.6"/>'); return self
    def _text(self, x, y, s, size, anchor, colour=INK, italic=False):
        self.out.append(f'<text x="{n(x)}" y="{n(y)}" {FONT} font-size="{size}" font-weight="500" text-anchor="{anchor}" fill="{colour}"' + (' font-style="italic"' if italic else "") + f">{esc(s)}</text>"); return self
    def text(self, x, y, s, size=13, anchor="middle", italic=False): x, y = self.at((x, y)); return self._text(x, y, s, size, anchor, INK, italic)
    def point(self, x, y, name="", dx=8, dy=-8):
        self.dot((x, y)); px, py = self.at((x, y)); return self._text(px + dx, py + dy, name, 14, "start") if name else self
    def nts(self): return self._text(self.w - 8, 16, "NOT TO SCALE", 10.5, "end", GREY)
    @classmethod
    def graph(cls, x, y, alt, unit=32, yunit=None, xstep=1, ystep=1, grid=True, xname="x", yname="y"):
        """Axes with a grid. `unit` pixels for one across, `yunit` for one up; a number every xstep and ystep."""
        yu = yunit or unit; pad = 34; f = cls((x[1] - x[0]) * unit + 2 * pad, (y[1] - y[0]) * yu + 2 * pad, alt)
        f.map = lambda p: (pad + (p[0] - x[0]) * unit, pad + (y[1] - p[1]) * yu); f.unit, f.xr, f.yr = unit, x, y
        zx, zy = min(max(0, x[0]), x[1]), min(max(0, y[0]), y[1]); steps = lambda r, s: [r[0] + i * s for i in range(int(round((r[1] - r[0]) / s)) + 1)]
        if grid:
            for v in steps(x, xstep): f.line((v, y[0]), (v, y[1]), width=0.8, colour=PALE)
            for v in steps(y, ystep): f.line((x[0], v), (x[1], v), width=0.8, colour=PALE)
        f.arrow((x[0], zy), (x[1] + 14 / unit, zy), width=1.3); f.arrow((zx, y[0]), (zx, y[1] + 14 / yu), width=1.3)
        for v in steps(x, xstep):
            if v or y[0] >= 0 and x[0] >= 0: px, py = f.at((v, zy)); f._text(px, py + 16, f"{v:g}".replace("-", "−"), 11.5, "middle", GREY)
        for v in steps(y, ystep):
            if v: px, py = f.at((zx, v)); f._text(px - 7, py + 4, f"{v:g}".replace("-", "−"), 11.5, "end", GREY)
        px, py = f.at((x[1], zy)); f._text(px + 20, py + 4, xname, 13, "start" if len(xname) < 3 else "end", INK, len(xname) < 3) if len(xname) < 3 else f._text(px + 14, py + 31, xname, 12, "end")
        px, py = f.at((zx, y[1])); f._text(px + 6 if len(yname) > 2 else px, py - 18, yname, 13 if len(yname) < 3 else 12, "middle" if len(yname) < 3 else "start", INK, len(yname) < 3)
        return f
    def curve(self, fn, start=None, end=None, dash=False, steps=160):
        """Draws y = fn(x), breaking where it leaves the axes or is not defined."""
        a, b = start if start is not None else self.xr[0], end if end is not None else self.xr[1]; run = []
        for i in range(steps + 1):
            v = a + (b - a) * i / steps
            try: w = fn(v)
            except (ZeroDivisionError, ValueError, OverflowError): w = None
            if isinstance(w, (int, float)) and self.yr[0] - 1e-9 <= w <= self.yr[1] + 1e-9: run.append((v, w)); continue
            if len(run) > 1: self.path(run, dash)
            run = []
        if len(run) > 1: self.path(run, dash)
        return self
    def bar(self, x0, x1, height, shade=True): return self.poly([(x0, 0), (x1, 0), (x1, height), (x0, height)], shade)
    def save(self, name):
        """name: "<topic-slug>/<short-name>". Returns the `src` to put in the JSON."""
        path = f"public/figures/igcse-mathematics/{name}.svg"; os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as f: f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(self.w)} {n(self.h)}" width="{n(self.w)}" height="{n(self.h)}" role="img" stroke-linecap="round" stroke-linejoin="round"><title>{esc(self.alt)}</title>{"".join(self.out)}</svg>\n')
        return f"/figures/igcse-mathematics/{name}.svg"
