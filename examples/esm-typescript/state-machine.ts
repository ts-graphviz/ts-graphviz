import { attribute as _, digraph, toDot } from 'ts-graphviz';

/**
 * State Machine Diagram example using ts-graphviz.
 */
const G = digraph('FiniteStateMachine', {
  [_.rankdir]: 'LR',
  [_.size]: '8,5',
});

const start = G.node('__start__', {
  [_.shape]: 'point',
  [_.width]: 0.2,
});

const idle = G.node('Idle', { [_.shape]: 'circle' });
const running = G.node('Running', { [_.shape]: 'circle' });
const paused = G.node('Paused', { [_.shape]: 'circle' });
const stopped = G.node('Stopped', { [_.shape]: 'doublecircle' });

G.edge([start, idle]);
G.edge([idle, running], { [_.label]: 'start' });
G.edge([running, paused], { [_.label]: 'pause' });
G.edge([paused, running], { [_.label]: 'resume' });
G.edge([running, stopped], { [_.label]: 'stop' });
G.edge([paused, stopped], { [_.label]: 'stop' });

console.log(toDot(G));
