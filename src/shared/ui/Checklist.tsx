/* A list of rules or requirements, each with a check icon (import requirements). The icon is decorative. */
import { Icon } from './Icon';

export function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="checklist">
      {items.map((item) => <li key={item}><Icon name="check_circle" /><span>{item}</span></li>)}
    </ul>
  );
}
