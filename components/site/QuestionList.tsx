import { Plus } from "lucide-react";

export type Question = { id: string; q: string; a: string };

export function QuestionList({ items }: { items: Question[] }) {
  return (
    <div className="s-qa">
      {items.map(({ id, q, a }) => (
        <details key={id} id={id}>
          <summary>
            {q}
            <Plus aria-hidden strokeWidth={1.75} />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
