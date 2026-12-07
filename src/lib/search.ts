export const NODES = ["A", "B", "C", "D", "E", "F"] as const;
export type NodeId = (typeof NODES)[number];

export type Edge = { id: string; a: NodeId; b: NodeId; w: number };

export const LECTURE_EDGES: Edge[] = [
  { id: "AB", a: "A", b: "B", w: 4 },
  { id: "AC", a: "A", b: "C", w: 2 },
  { id: "BC", a: "B", b: "C", w: 1 },
  { id: "BD", a: "B", b: "D", w: 5 },
  { id: "CD", a: "C", b: "D", w: 8 },
  { id: "CE", a: "C", b: "E", w: 10 },
  { id: "DE", a: "D", b: "E", w: 2 },
  { id: "DF", a: "D", b: "F", w: 6 },
  { id: "EF", a: "E", b: "F", w: 3 },
];

export type Phase =
  | "init"
  | "pop"
  | "stale"
  | "skip"
  | "relax"
  | "goal"
  | "trace"
  | "done";

export type Frame = {
  line: number;
  phase: Phase;
  title: string;
  detail: string;
  dist: Partial<Record<NodeId, number>>;
  prev: Partial<Record<NodeId, NodeId>>;
  pq: { d: number; node: NodeId; stale: boolean }[];
  settled: NodeId[];
  current: NodeId | null;
  edgeId: string | null;
  edgeBetter: boolean;
  path: NodeId[];
};

export type SearchResult = {
  frames: Frame[];
  path: NodeId[];
  distance: number | null;
  runnerUp: { path: NodeId[]; distance: number } | null;
};

type Adj = Record<NodeId, { to: NodeId; w: number; id: string }[]>;

function buildAdj(edges: Edge[]): Adj {
  const adj: Adj = { A: [], B: [], C: [], D: [], E: [], F: [] };
  for (const e of edges) {
    adj[e.a].push({ to: e.b, w: e.w, id: e.id });
    adj[e.b].push({ to: e.a, w: e.w, id: e.id });
  }
  for (const n of NODES) adj[n].sort((p, q) => p.to.localeCompare(q.to));
  return adj;
}

export function edgeBetween(edges: Edge[], a: NodeId, b: NodeId): Edge | undefined {
  return edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
}

function rebuild(prev: Partial<Record<NodeId, NodeId>>, start: NodeId, goal: NodeId): NodeId[] | null {
  const chain: NodeId[] = [goal];
  const seen = new Set<NodeId>();
  while (chain[chain.length - 1] !== start) {
    const cur = chain[chain.length - 1];
    if (!cur || seen.has(cur)) return null;
    seen.add(cur);
    const parent = prev[cur];
    if (!parent) return null;
    chain.push(parent);
  }
  return chain.reverse();
}

function samePath(a: NodeId[], b: NodeId[]) {
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

export function formatPath(path: NodeId[]) {
  return path.join(" → ");
}

type PqItem = { d: number; node: NodeId };

export function search(edges: Edge[], start: NodeId, goal: NodeId): SearchResult {
  const blank = {
    dist: {} as Partial<Record<NodeId, number>>,
    prev: {} as Partial<Record<NodeId, NodeId>>,
    pq: [] as Frame["pq"],
    settled: [] as NodeId[],
    current: null as NodeId | null,
    edgeId: null as string | null,
    edgeBetter: false,
    path: [] as NodeId[],
  };

  if (start === goal) {
    const frame: Frame = {
      ...blank,
      line: 20,
      phase: "done",
      title: "Already there",
      detail: `${start} is both the start and the destination, so the distance is 0.`,
      dist: { [start]: 0 },
      settled: [start],
      current: start,
      path: [start],
    };
    return { frames: [frame], path: [start], distance: 0, runnerUp: null };
  }

  const adj = buildAdj(edges);
  const dist: Partial<Record<NodeId, number>> = { [start]: 0 };
  const prev: Partial<Record<NodeId, NodeId>> = {};
  const pq: PqItem[] = [{ d: 0, node: start }];
  const settled: NodeId[] = [];
  const frames: Frame[] = [];
  const goalHits: { d: number; prev: Partial<Record<NodeId, NodeId>> }[] = [];

  const snapPq = (): Frame["pq"] =>
    [...pq]
      .sort((a, b) => a.d - b.d || a.node.localeCompare(b.node))
      .map((item) => ({
        d: item.d,
        node: item.node,
        stale: item.d > (dist[item.node] ?? Number.POSITIVE_INFINITY),
      }));

  function push(partial: {
    line: number;
    phase: Phase;
    title: string;
    detail: string;
    current?: NodeId | null;
    edgeId?: string | null;
    edgeBetter?: boolean;
    path?: NodeId[];
  }) {
    frames.push({
      line: partial.line,
      phase: partial.phase,
      title: partial.title,
      detail: partial.detail,
      dist: { ...dist },
      prev: { ...prev },
      pq: snapPq(),
      settled: [...settled],
      current: partial.current ?? null,
      edgeId: partial.edgeId ?? null,
      edgeBetter: partial.edgeBetter ?? false,
      path: partial.path ? [...partial.path] : [],
    });
  }

  push({
    line: 4,
    phase: "init",
    title: `Begin at ${start}`,
    detail: `Distance to ${start} is 0. Every other place is unknown, so the priority queue holds only the start.`,
    current: start,
  });

  let found: number | null = null;

  while (pq.length) {
    pq.sort((a, b) => a.d - b.d || a.node.localeCompare(b.node));
    const item = pq.shift();
    if (!item) break;
    const best = dist[item.node] ?? Number.POSITIVE_INFINITY;
    if (item.d > best) {
      push({
        line: 8,
        phase: "stale",
        title: `Skip an old entry for ${item.node}`,
        detail: `${item.node} is still queued at ${item.d}, but a cheaper road already reached it in ${best}. Outdated entries are ignored.`,
        current: item.node,
      });
      continue;
    }

    push({
      line: 6,
      phase: "pop",
      title: `Expand ${item.node}`,
      detail:
        item.node === start
          ? `${start} leaves the queue first. A distance of 0 cannot be beaten.`
          : `${item.node} is the cheapest place still waiting, at distance ${item.d}. With roads that never go backwards, that cost is final.`,
      current: item.node,
    });

    if (item.node === goal) {
      found = item.d;
      settled.push(item.node);
      push({
        line: 10,
        phase: "goal",
        title: `${goal} is settled`,
        detail: `${goal} comes off the queue at ${item.d}. Nothing still waiting is cheaper, so this is the shortest distance.`,
        current: item.node,
      });
      break;
    }

    settled.push(item.node);

    for (const link of adj[item.node]) {
      const nd = item.d + link.w;
      const old = dist[link.to];
      if (old !== undefined && nd >= old) {
        push({
          line: 13,
          phase: "skip",
          title: `Road ${item.node}–${link.to} does not help`,
          detail: `Via ${item.node}, ${link.to} would cost ${nd}. That does not beat ${old}.`,
          current: item.node,
          edgeId: link.id,
          edgeBetter: false,
        });
        continue;
      }
      prev[link.to] = item.node;
      dist[link.to] = nd;
      pq.push({ d: nd, node: link.to });
      if (link.to === goal) goalHits.push({ d: nd, prev: { ...prev } });
      const improved = old !== undefined;
      push({
        line: 16,
        phase: "relax",
        title: improved ? `Improve ${link.to}` : `Reach ${link.to}`,
        detail: improved
          ? `${nd} via ${item.node} beats ${old}. ${link.to} now remembers ${item.node} as its parent.`
          : `${item.node} → ${link.to} costs ${link.w}. First known distance for ${link.to} is ${nd}, via ${item.node}.`,
        current: item.node,
        edgeId: link.id,
        edgeBetter: true,
      });
    }
  }

  const finalPrev = { ...prev };
  const path = found !== null ? rebuild(finalPrev, start, goal) : null;

  let runnerUp: SearchResult["runnerUp"] = null;
  if (path && goalHits.length >= 2) {
    const earlier = goalHits[goalHits.length - 2];
    if (earlier) {
      const alt = rebuild(earlier.prev, start, goal);
      if (alt && !samePath(alt, path)) runnerUp = { path: alt, distance: earlier.d };
    }
  }

  if (path && found !== null) {
    for (let k = 1; k <= path.length; k++) {
      const slice = path.slice(0, k);
      const last = slice[slice.length - 1];
      const finished = k === path.length;
      const worse =
        runnerUp && runnerUp.distance !== found
          ? ` ${formatPath(runnerUp.path)} costs ${runnerUp.distance} — worse by ${runnerUp.distance - found}.`
          : "";
      push({
        line: finished ? 20 : 19,
        phase: finished ? "done" : "trace",
        title: finished ? "Shortest path" : "Follow the parents",
        detail: finished
          ? `${formatPath(path)} totals ${found}.${worse}`
          : `Walking the parent links forward: ${formatPath(slice)}.`,
        current: last ?? null,
        path: slice,
      });
    }
  } else {
    push({
      line: 5,
      phase: "done",
      title: "No route",
      detail: `The queue emptied before ${goal} was reached. These roads do not connect ${start} to ${goal}.`,
    });
  }

  return {
    frames,
    path: path ?? [],
    distance: found,
    runnerUp,
  };
}
