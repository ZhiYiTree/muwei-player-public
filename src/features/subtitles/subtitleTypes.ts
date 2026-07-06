import type { SubtitleFormat } from "../filesystem/fileSystemTypes";

export interface SavedSubtitleBinding {
  mediaId: string;
  subtitleName: string;
  subtitleIdentityId: string;
  format: SubtitleFormat;
  addedAt: number;
}
