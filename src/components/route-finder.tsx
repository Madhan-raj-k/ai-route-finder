import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ambulance,
  Bot,
  Minus,
  Navigation,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Truck,
} from "lucide-react";
import {
  LECTURE_EDGES,
  NODES,
  formatPath,
  search,
  type Edge,
  type Frame,
  type NodeId,
} from "@/lib/search";

const VB = { w: 640, h: 460 };

const TEAM = [
  ["Ahmed Faraz M", "1SJ25CI002"],
  ["Bhanush G B", "1SJ25CI010"],
  ["Dharshan N S", "1SJ25CI017"],
  ["Madhan Raj K", "1SJ25CI027"],
  ["P Pavan Kumar", "1SJ25CI033"],
] as const;

const USES = [
  {
    icon: Navigation,
    title: "Navigation and ride-hailing",
    text: "A city is this graph with traffic stuffed into the edge weights.",
  },
  {
    icon: Truck,
    title: "Delivery and logistics",
    text: "The cheap tour is the one a warehouse can actually run.",
  },
  {
    icon: Ambulance,
    title: "Emergency routing",
    text: "When minutes matter, the first feasible road is not good enough.",
  },
  {
    icon: Bot,
    title: "Robots, drones, game AI",
    text: "Anything that has to move needs a path, not a hunch.",
  },
] as const;

const NEXT = [
  ["Live traffic", "Change a weight and the same search answers again."],
  ["A* search", "A heuristic aims the queue toward the destination."],
  ["OpenStreetMap", "Swap this sketch for a real street graph."],
  ["Travel-time models", "Let a model predict the weight instead of typing it."],
] as const;

type Seg = { s: string; k?: "kw" | "num" | "cm" };

const CODE: Seg[][] = [
  [{ s: "import ", k: "kw" }, { s: "heapq" }],
  [],
  [
    { s: "def ", k: "kw" },
    { s: "shortest_path(graph, start, goal):" },
  ],
  [{ s: "    dist, prev = {start: " }, { s: "0", k: "num" }, { s: "}, {}" }],
  [{ s: "    pq = [(" }, { s: "0", k: "num" }, { s: ", start)]" }],
  [{ s: "    while ", k: "kw" }, { s: "pq:" }],
  [{ s: "        d, node = heapq.heappop(pq)" }],
  [
    { s: "        if ", k: "kw" },
    { s: "d > dist.get(node, float(" },
    { s: '"inf"', k: "cm" },
    { s: ")):" },
  ],
  [{ s: "            continue", k: "kw" }],
  [{ s: "        if ", k: "kw" }, { s: "node == goal:" }],
  [{ s: "            break", k: "kw" }],
  [{ s: "        for ", k: "kw" }, { s: "nxt, w in graph[node].items():" }],
  [{ s: "            nd = d + w" }],
  [
    { s: "            if ", k: "kw" },
    { s: "nd < dist.get(nxt, float(" },
    { s: '"inf"', k: "cm" },
    { s: ")):" },
  ],
  [{ s: "                dist[nxt] = nd" }],
  [{ s: "                prev[nxt] = node" }],
  [{ s: "                heapq.heappush(pq, (nd, nxt))" }],
  [{ s: "    path = [goal]" }],
  [{ s: "    while ", k: "kw" }, { s: "path[-1] != start:" }],
  [{ s: "        path.append(prev[path[-1]])" }],
  [{ s: "    return ", k: "kw" }, { s: "path[::-1], dist[goal]" }],
];

function freshEdges(): Edge[] {
  return LECTURE_EDGES.map((e) => ({ ...e }));
}

function freshPos(): Record<NodeId, { x: number; y: number }> {
  return {
    A: { x: 112, y: 228 },
    B: { x: 240, y: 118 },
    C: { x: 240, y: 348 },
    D: { x: 412, y: 156 },
    E: { x: 412, y: 318 },
    F: { x: 528, y: 228 },
  };
}

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const tap =
  "transition-transform duration-150 ease-out active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber";

function segClass(k: Seg["k"]) {
  if (k === "kw" || k === "num") return "text-amber";
  if (k === "cm") return "text-muted";
  return "text-fg";
}

function CodeBlock({ line, windowed }: { line: number; windowed?: boolean }) {
  const start = windowed ? Math.max(0, Math.min(CODE.length - 5, line - 2)) : 0;
  const rows = windowed ? CODE.slice(start, start + 5) : CODE;
  return (
    <div className="code overflow-x-auto text-sm leading-6">
      {rows.map((segs, offset) => {
        const i = start + offset;
        const active = i === line;
        return (
          <div
            key={i}
            className={cx(
              "border-l-2 px-3 whitespace-pre",
              active ? "border-amber bg-amber/15" : "border-transparent",
            )}
          >
            <span className="mr-3 inline-block w-6 text-right text-muted tabular-nums">{i + 1}</span>
            {segs.length === 0 ? " " : segs.map((seg, j) => (
              <span key={j} className={segClass(seg.k)}>
                {seg.s}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function pairsOf(path: NodeId[]): [NodeId, NodeId][] {
  const out: [NodeId, NodeId][] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (a && b) out.push([a, b]);
  }
  return out;
}

function hasPair(pairs: [NodeId, NodeId][], a: NodeId, b: NodeId) {
  return pairs.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
}

function RouteLine({
  x1,
  y1,
  x2,
  y2,
  animate,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  animate: boolean;
}) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const [on, setOn] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, [animate]);
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      className="route-draw"
      stroke="var(--color-amber)"
      strokeWidth={8}
      strokeLinecap="round"
      strokeDasharray={len}
      strokeDashoffset={on ? 0 : len}
    />
  );
}

export function RouteFinder() {
  const [edges, setEdges] = useState<Edge[]>(freshEdges);
  const [start, setStart] = useState<NodeId>("A");
  const [goal, setGoal] = useState<NodeId>("F");
  const [pos, setPos] = useState(freshPos);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [speed, setSpeed] = useState<720 | 260>(720);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState<number | null>(null);

  const weightKey = edges.map((e) => `${e.id}:${e.w}`).join("|");
  const result = useMemo(() => search(edges, start, goal), [edges, start, goal]);
  const len = result.frames.length;
  const shown = Math.min(index ?? len - 1, len - 1);
  const frame: Frame = result.frames[shown] ?? result.frames[0]!;
  const atEnd = shown >= len - 1;

  const playingRef = useRef(playing);
  const indexRef = useRef(index);
  const lenRef = useRef(len);
  playingRef.current = playing;
  indexRef.current = index;
  lenRef.current = len;

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: NodeId; moved: boolean; px: number; py: number } | null>(null);

  useEffect(() => {
    setIndex(null);
    setPlaying(false);
  }, [start, goal, weightKey]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setIndex((cur) => {
        const at = cur ?? 0;
        if (at >= lenRef.current - 1) return at;
        return at + 1;
      });
    }, speed);
    return () => window.clearInterval(id);
  }, [playing, speed]);

  useEffect(() => {
    if (playing && shown >= len - 1) setPlaying(false);
  }, [playing, shown, len]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === " ") {
        e.preventDefault();
        const total = lenRef.current;
        const cur = indexRef.current ?? total - 1;
        const ended = cur >= total - 1;
        if (playingRef.current) setPlaying(false);
        else if (ended) {
          setIndex(0);
          setPlaying(true);
        } else setPlaying(true);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setPlaying(false);
        setIndex((cur) => {
          const total = lenRef.current;
          const at = cur ?? total - 1;
          return at >= total - 1 ? 0 : at + 1;
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toVb(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * VB.w,
      y: ((clientY - rect.top) / rect.height) * VB.h,
    };
  }

  function setWeight(id: string, w: number) {
    const next = Math.min(30, Math.max(1, w));
    setEdges((prev) => prev.map((e) => (e.id === id ? { ...e, w: next } : e)));
  }

  function pickStart(n: NodeId) {
    if (n === goal) setGoal(start);
    setStart(n);
  }

  function pickGoal(n: NodeId) {
    if (n === start) setStart(goal);
    setGoal(n);
  }

  function onPrimary() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (atEnd) {
      setIndex(0);
      setPlaying(true);
      return;
    }
    setPlaying(true);
  }

  function onStep() {
    setPlaying(false);
    setIndex((cur) => {
      const at = cur ?? len - 1;
      return at >= len - 1 ? 0 : at + 1;
    });
  }

  function resetAll() {
    setEdges(freshEdges());
    setPos(freshPos());
    setStart("A");
    setGoal("F");
    setSelectedId(null);
    setPlaying(false);
    setIndex(null);
  }

  const selected = edges.find((e) => e.id === selectedId) ?? null;
  const de = edges.find((e) => e.id === "DE");
  const jammed = (de?.w ?? 2) !== 2;
  const known = frame.dist[goal];
  const distanceLabel = frame.phase === "done" && result.distance !== null ? result.distance : known;

  const routePairs = pairsOf(frame.path);
  const treePairs = NODES.flatMap((n) => {
    const parent = frame.prev[n];
    return parent ? ([[parent, n]] as [NodeId, NodeId][]) : [];
  });
  const altPairs =
    frame.phase === "done" && result.runnerUp
      ? pairsOf(result.runnerUp.path).filter(([a, b]) => !hasPair(routePairs, a, b))
      : [];

  const exploring =
    frame.phase === "init" ||
    frame.phase === "pop" ||
    frame.phase === "relax" ||
    frame.phase === "skip" ||
    frame.phase === "stale" ||
    frame.phase === "goal";
  const tracing = frame.phase === "trace" || frame.phase === "done";

  const steps = [
    { n: "1", title: "Build the graph", text: "Places, weighted roads", state: "done" as const },
    { n: "2", title: "Pick Dijkstra", text: "Cheapest node first", state: "done" as const },
    {
      n: "3",
      title: "Explore",
      text: "Priority queue",
      state: exploring ? ("active" as const) : tracing ? ("done" as const) : ("idle" as const),
    },
    {
      n: "4",
      title: "Trace back",
      text: "Follow parents",
      state: tracing ? ("active" as const) : ("idle" as const),
    },
  ];

  function nodeLook(id: NodeId) {
    if (frame.path.includes(id)) return "bg-amber text-bg";
    const live = frame.current === id && frame.phase !== "trace" && frame.phase !== "done";
    if (live) return cx("bg-amber text-bg node-live");
    if (frame.settled.includes(id)) return "bg-fg text-bg";
    if (frame.pq.some((q) => q.node === id && !q.stale) || frame.dist[id] !== undefined) {
      return "bg-bg text-fg ring-2 ring-amber";
    }
    return "bg-bg text-fg ring-1 ring-fg/25";
  }

  return (
    <div className="min-h-screen text-fg">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <a href="#lab" className="font-display text-xl text-fg">
          Route Finder
        </a>
        <nav className="flex items-center gap-1 text-sm">
          {[
            ["#lab", "Lab"],
            ["#why", "Why"],
            ["#code", "Code"],
            ["#team", "Team"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-muted transition-colors duration-150 hover:text-fg"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20">
        <section
          id="lab"
          className="grid items-start gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-x-8"
        >
          <div className="lg:col-start-1">
            <p className="text-sm font-medium tracking-widest text-amber uppercase">
              Finding the shortest path
            </p>
            <h1 className="mt-2 text-4xl leading-tight text-fg sm:text-5xl">AI Route Finder</h1>
            <p className="mt-3 max-w-md text-lg leading-relaxed text-muted">
              Places are nodes. Roads are weighted edges. Replay the search and watch a priority
              queue spend itself on the cheapest place first.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Ahmed Faraz M · Bhanush G B · Dharshan N S · Madhan Raj K · P Pavan Kumar
            </p>
          </div>

          <div className="max-lg:order-2 lg:col-start-2 lg:row-span-3 lg:row-start-1">
            <div className="rounded-3xl bg-surface p-2 ring-1 ring-fg/10">
              <div
                className="relative"
                role="group"
                aria-label="Map. Drag a place to rearrange it. Tap a place to set the destination. Tap a number to edit that road."
              >
                <div className="overflow-hidden rounded-2xl bg-bg">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${VB.w} ${VB.h}`}
                  className="pointer-events-none block h-auto w-full text-fg"
                >
                  <defs>
                    <pattern id="sheet" width="32" height="32" patternUnits="userSpaceOnUse">
                      <path d="M32 0H0V32" fill="none" stroke="currentColor" strokeOpacity="0.08" />
                    </pattern>
                  </defs>
                  <rect width={VB.w} height={VB.h} fill="url(#sheet)" />
                  {edges.map((e) => {
                    const a = pos[e.a];
                    const b = pos[e.b];
                    const onRoute = hasPair(routePairs, e.a, e.b);
                    const onTree = hasPair(treePairs, e.a, e.b);
                    const considered = frame.edgeId === e.id;
                    if (onRoute) return null;
                    return (
                      <line
                        key={e.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={considered && frame.edgeBetter ? "var(--color-amber)" : "currentColor"}
                        strokeOpacity={considered ? 1 : onTree ? 0.5 : 0.28}
                        strokeWidth={considered ? 5 : onTree ? 3 : 2}
                        strokeLinecap="round"
                      />
                    );
                  })}
                  {altPairs.map(([a, b]) => (
                    <line
                      key={`alt-${a}${b}`}
                      x1={pos[a].x}
                      y1={pos[a].y}
                      x2={pos[b].x}
                      y2={pos[b].y}
                      stroke="currentColor"
                      strokeOpacity={0.45}
                      strokeWidth={3}
                      strokeDasharray="2 10"
                      strokeLinecap="round"
                    />
                  ))}
                  {routePairs.map(([a, b]) => (
                    <RouteLine
                      key={`route-${a}${b}`}
                      x1={pos[a].x}
                      y1={pos[a].y}
                      x2={pos[b].x}
                      y2={pos[b].y}
                      animate={playing}
                    />
                  ))}
                </svg>
                </div>

                {edges.map((e) => {
                  const a = pos[e.a];
                  const b = pos[e.b];
                  const dx = b.x - a.x;
                  const dy = b.y - a.y;
                  const len = Math.hypot(dx, dy) || 1;
                  const x = Math.min(VB.w - 30, Math.max(30, (a.x + b.x) / 2 + (-dy / len) * 20));
                  const y = Math.min(VB.h - 30, Math.max(30, (a.y + b.y) / 2 + (dx / len) * 20));
                  const onRoute = hasPair(routePairs, e.a, e.b);
                  const on = selectedId === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      aria-pressed={on}
                      aria-label={`Road ${e.a} to ${e.b}, length ${e.w}. Edit this road.`}
                      onClick={() => setSelectedId(e.id)}
                      style={{ left: `${(x / VB.w) * 100}%`, top: `${(y / VB.h) * 100}%` }}
                      className={cx(
                        "absolute z-20 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-sm font-medium tabular-nums",
                        tap,
                        onRoute
                          ? "bg-amber text-bg"
                          : on
                            ? "bg-bg text-amber ring-2 ring-amber"
                            : "bg-surface text-fg ring-1 ring-fg/20",
                      )}
                    >
                      {e.w}
                    </button>
                  );
                })}

                {NODES.map((id) => {
                  const p = pos[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-label={
                        id === start
                          ? `Place ${id}, the start. Drag to move.`
                          : id === goal
                            ? `Place ${id}, the destination. Drag to move.`
                            : `Place ${id}. Set as destination, or drag to move.`
                      }
                      style={{ left: `${(p.x / VB.w) * 100}%`, top: `${(p.y / VB.h) * 100}%` }}
                      className={cx(
                        "absolute z-10 flex size-12 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full font-display text-lg",
                        tap,
                        "cursor-grab active:cursor-grabbing",
                        nodeLook(id),
                      )}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        dragRef.current = { id, moved: false, px: e.clientX, py: e.clientY };
                      }}
                      onPointerMove={(e) => {
                        const drag = dragRef.current;
                        if (!drag || drag.id !== id) return;
                        if (Math.hypot(e.clientX - drag.px, e.clientY - drag.py) > 8) drag.moved = true;
                        if (!drag.moved) return;
                        const pt = toVb(e.clientX, e.clientY);
                        if (!pt) return;
                        setPos((prev) => ({
                          ...prev,
                          [id]: {
                            x: Math.min(VB.w - 48, Math.max(48, pt.x)),
                            y: Math.min(VB.h - 48, Math.max(48, pt.y)),
                          },
                        }));
                      }}
                      onPointerUp={() => {
                        const drag = dragRef.current;
                        dragRef.current = null;
                        if (!drag || drag.id !== id || drag.moved) return;
                        if (id !== start) pickGoal(id);
                      }}
                    >
                      {id}
                      {(id === start || id === goal) && (
                        <span
                          className={cx(
                            "pointer-events-none absolute left-1/2 -translate-x-1/2 font-sans text-sm font-medium text-muted",
                            p.y > VB.h * 0.55 ? "bottom-full mb-1" : "top-full mt-1",
                          )}
                        >
                          {id === start ? "from" : "to"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 px-3 py-3 text-sm text-muted">
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-full bg-amber" /> On the route
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-full bg-fg" /> Expanded
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-full ring-2 ring-amber" /> In the queue
                </span>
              </div>
            </div>
          </div>

          <div className="max-lg:order-1 lg:col-start-1">
            <div className="rounded-3xl bg-surface p-4 ring-1 ring-fg/10">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-sm text-muted">
                    {frame.phase === "done" ? "Shortest distance" : "Best distance so far"}
                  </p>
                  <p className="font-display text-5xl leading-none text-amber tabular-nums">
                    {distanceLabel === undefined ? "—" : distanceLabel}
                  </p>
                </div>
                <p className="text-sm text-muted tabular-nums">
                  {shown + 1} / {len}
                </p>
              </div>
              <p className="mt-3 font-display text-xl leading-snug text-fg">
                {frame.path.length > 0 ? formatPath(frame.path) : "Path not traced yet"}
              </p>
              {frame.phase === "done" && result.runnerUp && (
                <p className="mt-1 text-sm text-muted">
                  Also considered {formatPath(result.runnerUp.path)} at {result.runnerUp.distance}.
                  The dashed road is the one it rejected.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onPrimary}
                  className={cx(
                    "inline-flex h-11 items-center gap-2 rounded-full bg-amber px-5 font-medium text-bg",
                    tap,
                  )}
                >
                  <span className="relative size-4" aria-hidden>
                    <Play
                      className={cx(
                        "absolute inset-0 ml-0.5 size-4",
                        !playing && !atEnd ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <Pause
                      className={cx("absolute inset-0 size-4", playing ? "opacity-100" : "opacity-0")}
                    />
                    <RotateCcw
                      className={cx(
                        "absolute inset-0 size-4",
                        !playing && atEnd ? "opacity-100" : "opacity-0",
                      )}
                    />
                  </span>
                  {playing ? "Pause" : atEnd ? "Replay" : "Play"}
                </button>
                <button
                  type="button"
                  onClick={onStep}
                  className={cx(
                    "inline-flex h-11 items-center gap-2 rounded-full bg-fg/10 px-4 font-medium text-fg",
                    tap,
                  )}
                >
                  <SkipForward className="size-4" aria-hidden />
                  Step
                </button>
                {!atEnd && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setIndex(null);
                    }}
                    className={cx(
                      "inline-flex h-11 items-center rounded-full bg-fg/10 px-4 font-medium text-fg",
                      tap,
                    )}
                  >
                    Show route
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex max-lg:order-3 flex-col gap-4 lg:col-start-1">
            <div className="rounded-3xl bg-surface p-4 ring-1 ring-fg/10">
              <div className="flex items-center gap-2" role="group" aria-label="Playback pace">
                {(
                  [
                    [720, "Teach"],
                    [260, "Fast"],
                  ] as const
                ).map(([ms, label]) => (
                  <button
                    key={ms}
                    type="button"
                    aria-pressed={speed === ms}
                    onClick={() => setSpeed(ms)}
                    className={cx(
                      "h-11 rounded-full px-4 text-sm font-medium",
                      tap,
                      speed === ms ? "bg-amber text-bg" : "bg-fg/10 text-fg",
                    )}
                  >
                    {label}
                  </button>
                ))}
                <span className="hidden text-sm text-muted sm:inline">Space plays · → steps</span>
              </div>
              <div className="mt-4" aria-live="polite">
                <p className="font-display text-2xl leading-snug text-fg">{frame.title}</p>
                <p className="mt-1 text-base leading-relaxed text-muted">{frame.detail}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {steps.map((step) => (
                <div
                  key={step.n}
                  className={cx(
                    "rounded-2xl px-3 py-3 ring-1",
                    step.state === "active" ? "bg-amber text-bg ring-amber" : "ring-fg/10",
                  )}
                >
                  <p className="font-display text-lg leading-none">{step.n}</p>
                  <p
                    className={cx(
                      "mt-2 text-sm font-medium",
                      step.state === "idle" && "text-muted",
                      step.state === "done" && "text-fg",
                    )}
                  >
                    {step.title}
                  </p>
                  <p className={cx("text-sm", step.state === "active" ? "opacity-80" : "text-muted")}>
                    {step.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-2" aria-label="Trip and roads">
          <div className="rounded-3xl bg-surface p-4 ring-1 ring-fg/10">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm text-muted">From</p>
                <div className="flex flex-wrap gap-2">
                  {NODES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={n === start}
                      onClick={() => pickStart(n)}
                      className={cx(
                        "inline-flex size-11 items-center justify-center rounded-full font-display text-lg",
                        tap,
                        n === start ? "bg-amber text-bg" : "bg-fg/10 text-fg",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm text-muted">To</p>
                <div className="flex flex-wrap gap-2">
                  {NODES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={n === goal}
                      onClick={() => pickGoal(n)}
                      className={cx(
                        "inline-flex size-11 items-center justify-center rounded-full font-display text-lg",
                        tap,
                        n === goal ? "bg-amber text-bg" : "bg-fg/10 text-fg",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setWeight("DE", jammed ? 2 : 9)}
                className={cx(
                  "inline-flex h-11 items-center rounded-full px-4 font-medium",
                  tap,
                  jammed ? "bg-amber text-bg" : "bg-fg/10 text-fg",
                )}
              >
                {jammed ? "Reopen D–E" : "Jam D–E"}
              </button>
              <button
                type="button"
                onClick={resetAll}
                className={cx(
                  "inline-flex h-11 items-center rounded-full bg-fg/10 px-4 font-medium text-fg",
                  tap,
                )}
              >
                Reset map
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {jammed
                ? "D–E is no longer the cheap shortcut. Replay and the search should finish another way."
                : "Jam D–E raises that shortcut from 2 to 9. The amber route should lose to the direct finish."}
            </p>
            {selected && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-bg px-3 py-3">
                <div>
                  <p className="font-medium text-fg">
                    Road {selected.a}–{selected.b}
                  </p>
                  <p className="text-sm text-muted">Length the search will trust</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease length"
                    onClick={() => setWeight(selected.id, selected.w - 1)}
                    className={cx(
                      "inline-flex size-11 items-center justify-center rounded-full bg-fg/10 text-fg",
                      tap,
                    )}
                  >
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span className="w-8 text-center font-display text-2xl tabular-nums text-fg">
                    {selected.w}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase length"
                    onClick={() => setWeight(selected.id, selected.w + 1)}
                    className={cx(
                      "inline-flex size-11 items-center justify-center rounded-full bg-fg/10 text-fg",
                      tap,
                    )}
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-surface p-4 ring-1 ring-fg/10">
            <p className="text-sm text-muted">Priority queue, cheapest first</p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Priority queue">
              {frame.pq.length === 0 && <li className="text-sm text-muted">Empty</li>}
              {frame.pq.slice(0, 8).map((item, i) => (
                <li
                  key={`${item.node}-${item.d}-${i}`}
                  className={cx(
                    "rounded-full px-3 py-2 text-sm tabular-nums",
                    item.stale
                      ? "text-muted line-through"
                      : i === 0
                        ? "bg-amber text-bg"
                        : "bg-fg/10 text-fg",
                  )}
                >
                  {item.node} · {item.d}
                </li>
              ))}
            </ul>
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {NODES.map((n) => {
                const via = frame.prev[n];
                const d = frame.dist[n];
                return (
                  <li key={n} className="rounded-2xl bg-bg px-2 py-2 text-center">
                    <p className="font-display text-lg text-fg">{n}</p>
                    <p className="tabular-nums text-fg">{d === undefined ? "—" : d}</p>
                    <p className="text-sm text-muted">{via ? `via ${via}` : n === start ? "start" : "—"}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section id="why" className="mt-16 grid gap-8 border-t border-fg/10 pt-12 lg:grid-cols-[minmax(0,18rem)_1fr] lg:gap-12">
          <div>
            <h2 className="text-3xl leading-tight text-fg">Why search at all</h2>
            <p className="mt-3 text-lg leading-relaxed text-muted">
              Given a start and a destination, return the path with the minimum total distance.
            </p>
          </div>
          <ol className="divide-y divide-fg/10">
            {[
              [
                "The problem",
                "Many roads connect two places. Choosing the shortest by hand is slow, and a wrong turn looks just like a right one.",
              ],
              [
                "The model",
                "Turn the map into a graph. A place is a node. A road is an edge carrying a distance. The question becomes arithmetic.",
              ],
              [
                "The search",
                "Dijkstra keeps a priority queue and always expands the cheapest unsettled place. The path it returns is optimal, not merely plausible.",
              ],
            ].map(([title, text], i) => (
              <li key={title} className="grid gap-2 py-5 sm:grid-cols-[8rem_1fr] sm:gap-6">
                <p className="font-display text-lg text-amber">0{i + 1}</p>
                <div>
                  <h3 className="text-xl text-fg">{title}</h3>
                  <p className="mt-1 leading-relaxed text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="code" className="mt-16 border-t border-fg/10 pt-12">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_1fr] lg:gap-12">
            <div>
              <h2 className="text-3xl leading-tight text-fg">A few lines of Python</h2>
              <p className="mt-3 leading-relaxed text-muted">
                <span className="text-fg">heapq</span> is the priority queue.{" "}
                <span className="text-fg">prev</span> remembers each place’s parent so the path can be
                rebuilt from the destination. The highlighted line is the one running in the lab.
              </p>
              <p className="mt-3 leading-relaxed text-muted">
                Line 8 is the guard the slides left out. Without it, an old queue entry expands the same
                place twice.
              </p>
              <dl className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-fg/10">
                  <dt className="text-sm text-muted">Time</dt>
                  <dd className="mt-1 font-display text-xl text-fg">O((V + E) log V)</dd>
                </div>
                <div className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-fg/10">
                  <dt className="text-sm text-muted">Lecture answer</dt>
                  <dd className="mt-1 font-display text-xl text-amber">A to F is 13</dd>
                </div>
              </dl>
            </div>
            <div className="min-w-0 rounded-3xl bg-surface p-3 ring-1 ring-fg/10 sm:p-4">
              <div className="mb-3 flex items-center justify-between px-3">
                <p className="text-sm text-muted">route_finder.py</p>
                <p className="text-sm text-amber tabular-nums">line {frame.line + 1}</p>
              </div>
              <CodeBlock line={frame.line} />
            </div>
          </div>
        </section>

        <section id="uses" className="mt-16 grid gap-10 border-t border-fg/10 pt-12 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl leading-tight text-fg">Where this shows up</h2>
            <ul className="mt-6 divide-y divide-fg/10">
              {USES.map((item) => (
                <li key={item.title} className="flex gap-4 py-4">
                  <item.icon className="mt-1 size-5 shrink-0 text-amber" aria-hidden />
                  <div>
                    <h3 className="text-xl text-fg">{item.title}</h3>
                    <p className="mt-1 leading-relaxed text-muted">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-3xl leading-tight text-fg">What to build next</h2>
            <ul className="mt-6 divide-y divide-fg/10">
              {NEXT.map(([title, text]) => (
                <li key={title} className="py-4">
                  <h3 className="text-xl text-fg">{title}</h3>
                  <p className="mt-1 leading-relaxed text-muted">{text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 leading-relaxed text-fg">
              Python plus graph search is enough for a fast, optimal route. The same loop is what a
              real map grows out of.
            </p>
          </div>
        </section>

        <section id="team" className="mt-16 border-t border-fg/10 pt-12">
          <h2 className="text-3xl leading-tight text-fg">The team</h2>
          <ul className="mt-4 divide-y divide-fg/10">
            {TEAM.map(([name, usn]) => (
              <li key={usn} className="flex items-baseline justify-between gap-4 py-4">
                <span className="font-display text-2xl text-fg">{name}</span>
                <span className="text-sm text-muted tabular-nums">{usn}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 font-display text-3xl leading-tight text-fg sm:text-4xl">
            Questions? We would be happy to help you find the way.
          </p>
        </section>
      </main>
    </div>
  );
}
