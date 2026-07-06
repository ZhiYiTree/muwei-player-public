import cliffs from "../assets/cliffs.jpg";
import lighthouse from "../assets/lighthouse.jpg";
import ocean from "../assets/ocean.jpg";

export type MediaItem = { id: number; title: string; subtitle: string; duration: string; progress: number; image: string };

export const mediaItems: MediaItem[] = [
  { id: 1, title: "冰岛之境", subtitle: "光与风的诗篇", duration: "1:54:08", progress: 31, image: cliffs },
  { id: 2, title: "大西洋灯塔", subtitle: "海岸纪录片", duration: "1:26:14", progress: 67, image: lighthouse },
  { id: 3, title: "潮汐之间", subtitle: "自然影像", duration: "48:32", progress: 12, image: ocean },
];

export const recentItems = [
  { ...mediaItems[0], lastPlayed: "刚刚" },
  { ...mediaItems[1], lastPlayed: "今天 14:32" },
  { ...mediaItems[2], lastPlayed: "昨天 21:18" },
  { ...mediaItems[0], id: 4, title: "北海漫游", duration: "2:13:47", lastPlayed: "昨天 18:05" },
];
