// What each machine does, in plain words. The story, the machine guide and the first-use popups all read this,
// so a new machine needs one entry here and one drawing in Scenes.tsx.
import { PARTS, type PartId, type StationId } from './engine.ts';

export interface MachineInfo { /** What you stand at: "You run the lathe." */ the: string; /** One line for someone who has never seen one. */ does: string; /** Everyday things made this way. */ makes: string; /** How the player works it. */ you: string; /** The words engineers use. */ aka: string }
export const MACHINES: Record<StationId, MachineInfo> = {
  cast: { the: 'the furnace', does: 'Pours melted metal into a mould. When it cools, it has the shape of the mould.', makes: 'Frying pans, engine blocks, tap bodies', you: 'Wait until the metal is cool enough, then pour at a steady speed.', aka: 'Sand casting. The mould is packed sand, used once.' },
  forge: { the: 'the forging press', does: 'Heats metal until it glows, then presses it into shape. This makes it very strong.', makes: 'Spanners, axles, hammer heads', you: 'Watch the metal heat up and strike at the right moment.', aka: 'Closed-die forging. The two halves of the shape are called dies.' },
  lathe: { the: 'the lathe', does: 'Spins a metal bar while a sharp tool shaves it down to size. It makes round parts.', makes: 'Bolts, wheels, pistons', you: 'Cut most of the metal first, then finish gently to the exact size.', aka: 'Turning. A computer-controlled one is a CNC lathe or turning centre.' },
  mill: { the: 'the CNC mill', does: 'Holds a metal block still while a spinning cutter carves pockets, slots and holes in it.', makes: 'Phone frames, brackets, machine parts', you: 'Show the machine where the block is, then keep the cutter at a steady speed.', aka: 'VMC, short for vertical machining centre. CNC means computer controlled.' },
  weld: { the: 'the welding station', does: 'Joins two pieces of metal along a seam. Only the edges melt, and they set into one strong joint.', makes: 'Bike frames, gates, car bodies', you: 'Move the torch along the seam at a steady speed.', aka: 'MIG or gas-shielded arc welding. The line it leaves is called a bead.' },
  asm: { the: 'the assembly bench', does: 'Puts finished parts together: a shaft goes into a housing, and a cover is bolted on.', makes: 'Gearboxes, pumps, motors', you: 'Press the bearing on, then tighten the bolts.', aka: 'Press fitting. The bearing is slightly too small for the shaft, so it grips.' },
  qc: { the: 'the final check', does: 'Checks every part. Good ones go to the truck and bad ones are repaired or thrown away.', makes: 'The last stop for every part', you: 'Nothing to do here. It runs by itself.', aka: 'QC, short for quality control. Parts are measured and X-rayed.' },
};
/** The order the machines are introduced in, roughly the way metal moves through the shop. */
export const MACHINE_ORDER: StationId[] = ['cast', 'forge', 'lathe', 'mill', 'weld', 'asm', 'qc'];

export const WORDS: [string, string][] = [
  ['Changeover', 'Swapping the tooling so a machine can make a different part. Nothing gets made meanwhile.'],
  ['Tool wear', 'Cutting tools go blunt. Past the mark on the bar, parts start to fail, so change the tool.'],
  ['Rework', 'A part that can still be saved goes back to be fixed.'],
  ['Scrap', 'A part that can’t be saved. You lose the metal and the time.'],
  ['Yield', 'The share of parts that come out right the first time.'],
];

/** A route in words a newcomer can follow. */
export const routeText = (names: string[]) => names.join(' → ').replace(/QC$/, 'final check (QC)');

/** What the player is about to do to this part. */
export function goalFor(id: StationId, part: PartId): string {
  const route = PARTS[part].route, blank = route.includes('cast') && id !== 'cast' ? 'casting' : route.includes('forge') && id !== 'forge' ? 'forging' : null;
  if (id === 'lathe') return blank ? `Cut this ${blank} to the right size` : 'Cut this bar to the right size';
  if (id === 'forge') return 'Press this hot metal into shape';
  if (id === 'cast') return 'Fill the mould with melted metal';
  if (id === 'mill') return part === 'plate' ? 'Cut the pocket in this plate' : `Cut the pocket in this ${blank ?? 'block'}`;
  if (id === 'weld') return 'Join the two pieces with a clean seam';
  return 'Fit the bearing, then close the cover';
}

/** A story is a few pages with one moving picture each. A later pack adds its own here, with its own machines. */
export interface Page { art: 'shop' | 'machines' | 'job' | 'goal'; title: string; text: string; machines?: StationId[] }
export const STORIES: Record<string, Page[]> = {
  story: [
    { art: 'shop', title: 'This shop is yours now', text: 'Metal comes in, your machines turn it into parts, and a truck takes the parts to customers.' },
    { art: 'machines', title: 'Meet your machines', text: '', machines: MACHINE_ORDER },
    { art: 'job', title: 'You run one machine', text: 'The others run themselves. When a part is ready for you, your machine turns blue. Tap it.' },
    { art: 'goal', title: 'Ship on time, make a profit', text: 'Every good part you ship earns money. Late orders and wasted metal cost you.' },
  ],
};
