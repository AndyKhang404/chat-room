export interface ChatTheme {
  id: string;
  name: string;
  /** màu accent chính của phòng */
  accent: string;
  /** 2 đầu gradient của bubble tin nhắn của mình */
  bubbleFrom: string;
  bubbleTo: string;
}

/**
 * Preset theme cuộc trò chuyện (giống Messenger: đổi accent + bubble của cả
 * phòng). Mọi gradient đều đủ đậm để chữ trắng đạt contrast đọc được.
 */
export const CHAT_THEMES: ChatTheme[] = [
  { id: "indigo", name: "Mặc định", accent: "#4F46E5", bubbleFrom: "#4F46E5", bubbleTo: "#6366F1" },
  { id: "violet", name: "Tím", accent: "#7C3AED", bubbleFrom: "#7C3AED", bubbleTo: "#A855F7" },
  { id: "pink", name: "Hồng", accent: "#DB2777", bubbleFrom: "#DB2777", bubbleTo: "#EC4899" },
  { id: "ocean", name: "Đại dương", accent: "#0284C7", bubbleFrom: "#0369A1", bubbleTo: "#06B6D4" },
  { id: "sunset", name: "Hoàng hôn", accent: "#EA580C", bubbleFrom: "#EA580C", bubbleTo: "#F59E0B" },
  { id: "lavender", name: "Oải hương", accent: "#7E22CE", bubbleFrom: "#7E22CE", bubbleTo: "#C084FC" },
  { id: "mint", name: "Bạc hà", accent: "#059669", bubbleFrom: "#047857", bubbleTo: "#34D399" },
  { id: "dark", name: "Tối", accent: "#374151", bubbleFrom: "#1F2937", bubbleTo: "#4B5563" },
];

export const DEFAULT_CHAT_THEME = CHAT_THEMES[0];
