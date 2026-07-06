import { Clock3, FileVideo2, FolderOpen, Home as HomeIcon, Play, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import type { RecentMediaItem } from "../../features/storage/storageTypes";
import { formatTime } from "../../features/playback/playbackTypes";
import { mediaHistory, useRecentMedia } from "../../features/storage/mediaHistoryStore";
import { useMediaPoster } from "../../features/assets/useMediaPoster";
import { LumiGlassButton, LumiGlassSurface, LumiGlassTile } from "../glass";
import { toast } from "../ui/Toast";
import lumiPosterFallback from "../../assets/lumi-poster-fallback.png";

type Props = { onChooseFile: () => void; onResumeRecent: (item: RecentMediaItem) => void };

function relativeTime(ts: number) {
  const minutes = Math.floor((Date.now() - ts) / 60000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days} 天前` : new Date(ts).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function StoredPoster({ item, className }: { item: RecentMediaItem; className: string }) {
  const { url, tint } = useMediaPoster(item.id, item.posterTint);
  if (url) return <span className={`${className} has-poster`} style={{ backgroundImage: `url("${url}")` }} />;
  return (
    <span className={`${className} poster-fallback`} style={{ "--poster-tint": tint } as CSSProperties}>
      <img src={lumiPosterFallback} alt="" aria-hidden="true" />
      <FileVideo2 aria-hidden="true" />
    </span>
  );
}

function MediaCard({ item, onOpen }: { item: RecentMediaItem; onOpen: () => void }) {
  return (
    <button className="library-card" onClick={onOpen}>
      <StoredPoster item={item} className="library-card__poster" />
      <span className="library-card__shade" />
      <span className="library-card__play"><Play size={18} fill="currentColor" /></span>
      <span className="library-card__copy"><strong>{item.title}</strong><small>{Math.round(item.progress)}% · {formatTime(item.duration)}</small></span>
      <span className="library-card__progress"><i style={{ width: `${item.progress}%` }} /></span>
    </button>
  );
}

export function Home({ onChooseFile, onResumeRecent }: Props) {
  const recent = useRecentMedia();
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => recent.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase())), [query, recent]);
  const continuing = filtered.filter((item) => item.progress > 0 && item.progress < 95).slice(0, 4);

  return (
    <main className="home-screen">
      <LumiGlassSurface className="home-sidebar" preset="popover">
        <div className="home-sidebar__brand"><span className="brand-mark">L</span><span><strong>Lumi</strong><small>本地影院</small></span></div>
        <nav aria-label="主导航">
          <button className="is-current"><HomeIcon size={18} />首页</button>
          <button onClick={() => document.getElementById("recent-media")?.scrollIntoView({ behavior: "smooth" })}><Clock3 size={18} />最近播放</button>
        </nav>
      </LumiGlassSurface>

      <div className="home-content">
        <header className="home-header">
          <div><span className="home-eyebrow">LUMI PLAYER</span><h1>你的本地影院</h1></div>
          <label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索最近播放" aria-label="搜索最近播放" /></label>
        </header>

        <section className="home-hero">
          <div className="home-hero__copy">
            <span>安静、清晰、兼容</span>
            <h2>{recent.length ? "继续你的下一帧" : "打开一个视频"}</h2>
            <p>{recent.length ? "从上次离开的地方继续，或打开另一部本地影片。" : "支持常见本地视频、字幕、倍速和高兼容播放。"}</p>
            <div className="home-hero__actions">
              <button className="hero-open" onClick={onChooseFile}><FolderOpen size={19} />打开文件</button>
              <LumiGlassButton className="home-hero__play" aria-label={continuing.length ? "继续播放" : "打开视频"} onClick={() => continuing[0] ? onResumeRecent(continuing[0]) : onChooseFile()}><Play size={18} fill="currentColor" /></LumiGlassButton>
            </div>
          </div>
        </section>

        {continuing.length > 0 && <section className="home-section">
          <div className="section-heading"><div><span>CONTINUE</span><h2>继续观看</h2></div></div>
          <div className="library-grid">{continuing.map((item) => <MediaCard key={item.id} item={item} onOpen={() => onResumeRecent(item)} />)}</div>
        </section>}

        <section className="home-section" id="recent-media">
          <div className="section-heading"><div><span>LIBRARY</span><h2>最近播放</h2></div>{recent.length > 0 && <button className="clear-button" onClick={() => { void mediaHistory.clear(); toast("已清空最近播放"); }}><Trash2 size={14} />清空</button>}</div>
          {filtered.length === 0 ? (
            <LumiGlassTile className="home-empty" interactive onClick={onChooseFile}><FolderOpen size={27} /><strong>{query ? "没有匹配的视频" : "还没有播放记录"}</strong><span>{query ? "换一个关键词试试" : "也可以直接把视频拖进窗口"}</span></LumiGlassTile>
          ) : (
            <LumiGlassTile className="recent-list">
              {filtered.slice(0, 8).map((item) => <div className="recent-row" key={item.id}>
                <button className="recent-row__main" onClick={() => onResumeRecent(item)}><StoredPoster item={item} className="recent-row__poster" /><span><strong>{item.title}</strong><small>{formatTime(item.duration)} · 本地视频</small></span><time>{relativeTime(item.lastPlayedAt)}</time><b>{Math.round(item.progress)}%</b></button>
                <LumiGlassButton compact aria-label="删除此记录" className="recent-row__delete" onClick={() => { void mediaHistory.remove(item.id); toast("已删除记录"); }}><Trash2 size={15} /></LumiGlassButton>
              </div>)}
            </LumiGlassTile>
          )}
        </section>
      </div>
    </main>
  );
}
