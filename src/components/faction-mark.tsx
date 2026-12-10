import { getFactionIcon } from '../lib/factions';

type FactionMarkProps = {
  name: string;
  color: string;
};

export function FactionMark({ name, color }: FactionMarkProps) {
  const icon = getFactionIcon(name);
  if (icon) {
    return <img src={icon} alt="" className="size-4" />;
  }
  return <span className="size-3 rounded-full" style={{ backgroundColor: color }} />;
}
