import { attribute as _, graph, toDot } from 'ts-graphviz';

/**
 * Network Topology Visualization example using ts-graphviz.
 */
const G = graph('NetworkTopology', {
  [_.layout]: 'neato',
  [_.overlap]: false,
});

const router = G.node('Router', { [_.shape]: 'diamond', [_.color]: 'blue' });
const switchA = G.node('SwitchA', { [_.shape]: 'box' });
const switchB = G.node('SwitchB', { [_.shape]: 'box' });

const server1 = G.node('Server1', { [_.shape]: 'ellipse' });
const server2 = G.node('Server2', { [_.shape]: 'ellipse' });
const client1 = G.node('Client1', { [_.shape]: 'ellipse' });

G.edge([router, switchA], { [_.label]: '10GbE' });
G.edge([router, switchB], { [_.label]: '10GbE' });
G.edge([switchA, server1], { [_.label]: '1GbE' });
G.edge([switchA, server2], { [_.label]: '1GbE' });
G.edge([switchB, client1], { [_.label]: '1GbE' });

console.log(toDot(G));
