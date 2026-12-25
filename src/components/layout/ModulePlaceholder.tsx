import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";

interface ModulePlaceholderProps {
  title: string;
  description: string;
  plannedItems: string[];
  phase?: string;
}

export function ModulePlaceholder({
  title,
  description,
  plannedItems,
  phase = "Phase 1B",
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {title}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">{description}</p>
        </div>
        <Badge variant="info">Siap di {phase}</Badge>
      </div>

      <Card>
        <CardContent className="p-6">
          <p className="text-sm font-semibold text-slate-900">
            Cakupan fitur yang akan diaktifkan pada modul ini:
          </p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {plannedItems.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                {item}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
