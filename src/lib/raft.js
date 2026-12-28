// A five-node Raft cluster to break, at a quarter of DistKV's real speed.
// Plain logic: Cluster.jsx ticks it and offers the buttons, Machine.jsx draws it.
export const SLOWDOWN = 4;
const TIMEOUT = 500 * SLOWDOWN; // DistKV's default election timeout
const VOTE = 110 * SLOWDOWN; // time for one vote to come back

export function createCluster(size = 5, random = Math.random) {
  const majority = Math.floor(size / 2) + 1;
  const name = (i) => `n${i + 1}`;
  const patience = () => TIMEOUT * (1 + random()); // Raft staggers these so that one node moves first
  const nodes = Array.from({ length: size }, (_, i) => ({ alive: true, role: i ? "follower" : "leader", wait: patience() }));
  const listeners = new Set();
  let term = 1;
  let votes = 0;
  let nextVote = 0;
  let leaderless = 0;
  let cutOff = 0;
  let snapshot;

  const find = (role) => nodes.findIndex((n) => n.alive && n.role === role);
  const alive = () => nodes.filter((n) => n.alive).length;
  const stuck = () => `Only ${alive()} of ${size} left. That is no majority, so the cluster refuses requests instead of guessing.`;
  const publish = (status) => {
    snapshot = { nodes: nodes.map(({ alive, role }) => ({ alive, role })), term, status };
    listeners.forEach((listener) => listener());
  };
  publish("n1 leads. Break a node and see what the others do.");

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    toggle(i) {
      const node = nodes[i];
      const wasLeader = node.alive && node.role === "leader";
      const wasCandidate = node.alive && node.role === "candidate";
      node.alive = !node.alive;
      node.role = "follower";
      node.wait = patience();
      const leader = find("leader");
      if (node.alive) {
        return publish(leader < 0
          ? alive() < majority ? stuck() : `${name(i)} is back. There is a majority again, so an election can go ahead.`
          : `${name(i)} is back and catching up from ${name(leader)}.`);
      }
      if (wasLeader) leaderless = 0;
      if (wasLeader || wasCandidate) nodes.forEach((n) => n.role === "follower" && (n.wait = patience()));
      if (alive() < majority) return publish(stuck());
      if (wasLeader) return publish(`${name(i)} was the leader. The others wait for a heartbeat that never comes.`);
      publish(leader < 0 ? `${name(i)} is down too. The rest still have a majority.` : `${name(i)} is down. ${name(leader)} still has a majority, so nothing stops.`);
    },

    tick(ms) {
      const leader = find("leader");
      if (leader >= 0) {
        if (alive() >= majority) {
          cutOff = 0;
          return;
        }
        // A leader that cannot reach a majority steps down.
        cutOff += ms;
        if (cutOff < TIMEOUT) return;
        cutOff = 0;
        leaderless = 0;
        nodes[leader].role = "follower";
        nodes[leader].wait = patience();
        return publish(stuck());
      }
      leaderless += ms;
      if (alive() < majority) return; // nobody asks for votes it cannot get
      const candidate = find("candidate");
      if (candidate < 0) {
        nodes.forEach((n) => (n.wait -= ms));
        const first = nodes.findIndex((n) => n.alive && n.wait <= 0);
        if (first < 0) return;
        nodes[first].role = "candidate";
        term += 1;
        votes = 1;
        nextVote = VOTE;
        return publish(`${name(first)} ran out of patience first and asks for votes.`);
      }
      nextVote -= ms;
      if (nextVote > 0) return;
      votes += 1;
      nextVote = VOTE;
      if (votes < majority) return;
      nodes[candidate].role = "leader";
      nodes.forEach((n) => (n.wait = patience()));
      publish(`${name(candidate)} leads with ${votes} of ${size} votes. At full speed that took ${(leaderless / SLOWDOWN / 1000).toFixed(2)} s.`);
    },
  };
}

export const cluster = createCluster();
// Where Machine.jsx last drew each node, in window pixels.
cluster.screen = [];
