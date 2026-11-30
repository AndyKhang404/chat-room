export interface Room {
  id: string;
  name: string;
  description: string;
  icon: "hash" | "code";
  themeId?: string;
}
