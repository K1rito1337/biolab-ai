export type Experiment = {
  id: string;
  name: string;
  type: string;
  temperature: string | number | null;
  result: number | null;
  status: "Completed" | "In progress";
  ph: number | null;
  hours: number | null;
  concentration: number | null;
  parameters?: Record<string, unknown>;
  createdAt: string;
};
