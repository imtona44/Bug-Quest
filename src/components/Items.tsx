import { useEffect, useState } from 'react';
import { getItems, subscribeItems, type Items as ItemCounts } from '../lib/items';
import './Items.css';

const ZERO: ItemCounts = { fifty: 0, swap: 0, heal: 0 };

// 8x8 pixel icons: a split square (50/50), two arrows (swap), a heart (heal).
const ICONS = {
  fifty: 'M1 1h3v6H1zM4 1h3v1H4zM4 6h3v1H4zM6 2h1v4H6z',
  swap: 'M1 2h5v1H1zM5 1h1v3H5zM6 2h1v1H6zM2 5h5v1H2zM2 4h1v3H2zM1 5h1v1H1z',
  heal: 'M1 0h2v1H1zM5 0h2v1H5zM0 1h8v2H0zM1 3h6v1H1zM2 4h4v1H2zM3 5h2v1H3z',
} as const;

const Icon = ({ kind }: { kind: keyof typeof ICONS }) => (
  <svg className={`items-icon items-${kind}`} viewBox="0 0 8 8" width="12" height="12" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
    <path d={ICONS[kind]} />
  </svg>
);

/** The header inventory: how many 50/50, Swap and Heal items you hold. */
export default function Items() {
  const [items, setItems] = useState<ItemCounts>(ZERO);
  useEffect(() => {
    const update = () => setItems(getItems());
    update();
    return subscribeItems(update);
  }, []);
  return (
    <p className="items-chip pixel" role="img" aria-label={`Items: ${items.fifty} 50/50, ${items.swap} Swap, ${items.heal} Heal`}>
      <span className="items-slot"><Icon kind="fifty" /><span className="items-n">{items.fifty}</span></span>
      <span className="items-slot"><Icon kind="swap" /><span className="items-n">{items.swap}</span></span>
      <span className="items-slot"><Icon kind="heal" /><span className="items-n">{items.heal}</span></span>
    </p>
  );
}
