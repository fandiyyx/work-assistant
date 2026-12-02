export type Todo = {
  id: number;
  text: string;
  category: string;
  due: string | null;
  done: boolean;
  created_at: string;
};

export type RecapMeta = {
  id: number;
  period_start: string;
  period_end: string;
  source: string;
  created_at: string;
};

export type Recap = RecapMeta & {
  records: [string, string, string[]][];
  overrides: Record<string, number>;
};

export type State = {
  todos: Todo[];
  categories: string[];
  settings: Record<string, string>;
  recaps: RecapMeta[];
  recap: Recap | null;
};
