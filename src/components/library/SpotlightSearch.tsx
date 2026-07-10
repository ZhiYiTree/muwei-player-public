import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { FolderOpen, Search, X } from "lucide-react";
import { gsap } from "gsap";
import { LumiGlassSurface } from "../glass";
import type { RecentMediaItem } from "../../features/storage/storageTypes";
import { formatTime } from "../../features/playback/playbackTypes";
import { useMediaPoster } from "../../features/assets/useMediaPoster";

type Props = {
  isOpen: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  onChooseFile: () => void;
  onResumeRecent: (item: RecentMediaItem) => void;
  filteredItems: RecentMediaItem[];
};

function SearchResult({ item, onOpen }: { item: RecentMediaItem; onOpen: () => void }) {
  const { url, tint } = useMediaPoster(item.id, item.posterTint);
  return (
    <button className="spotlight-result" onClick={onOpen}>
      {url ? (
        <span className="spotlight-result__poster has-poster" style={{ backgroundImage: `url("${url}")` }} />
      ) : (
        <span className="spotlight-result__poster" style={{ backgroundColor: tint || "rgba(255,255,255,0.1)" }} />
      )}
      <div className="spotlight-result__copy">
        <strong>{item.title}</strong>
        <small>{formatTime(item.duration)} · {Math.round(item.progress)}%</small>
      </div>
    </button>
  );
}

export function SpotlightSearch({ isOpen, query, onQueryChange, onClose, onChooseFile, onResumeRecent, filteredItems }: Props) {
  const modalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [mounted, setMounted] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  const [category, setCategory] = useState<"all" | "videos" | "history">("all");
  const lastHeightRef = useRef<number>(0);

  // Filter lists based on selected category
  const displayItems = useMemo(() => {
    let items = filteredItems;
    if (category === "history") {
      items = items.filter(item => item.progress > 0 && item.progress < 99);
    }
    return items;
  }, [category, filteredItems]);

  const hasAnyContent = displayItems.length > 0 || query.trim() !== "";

  // Dynamic height and elastic jelly morphing whenever list content or query changes
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal || !isOpen) return;

    const prevHeight = lastHeightRef.current || modal.offsetHeight;
    gsap.set(modal, { height: "auto" });
    const targetHeight = modal.offsetHeight;

    // Capsule pill radius is 30px (since single row height is ~58px), expanded card is 24px
    const targetRadius = hasAnyContent ? 24 : 30;

    if (prevHeight !== targetHeight) {
      gsap.killTweensOf(modal);
      const surface = modal.querySelector(".spotlight-surface");
      if (surface) gsap.killTweensOf(surface);

      const isExpanding = prevHeight < targetHeight;
      const duration = isExpanding ? 0.44 : 0.38;

      // Animate height and border radius together
      gsap.to([modal, surface], {
        borderRadius: targetRadius,
        duration: duration,
        ease: "power3.out"
      });

      // Multi-stage jelly bounce for natural physical organic vibration
      const tl = gsap.timeline();
      tl.fromTo(modal,
        {
          height: prevHeight,
          scaleY: isExpanding ? 0.94 : 1.03,
          scaleX: isExpanding ? 1.025 : 0.98,
          transformOrigin: "top center"
        },
        {
          height: targetHeight,
          scaleY: isExpanding ? 1.018 : 0.99,
          scaleX: isExpanding ? 0.99 : 1.008,
          duration: duration * 0.55,
          ease: "power2.out"
        }
      )
      .to(modal, {
        scaleY: isExpanding ? 0.993 : 1.004,
        scaleX: isExpanding ? 1.004 : 0.997,
        duration: duration * 0.28,
        ease: "power2.inOut"
      })
      .to(modal, {
        scaleY: 1,
        scaleX: 1,
        duration: duration * 0.17,
        ease: "power1.out",
        clearProps: "height,scaleY,scaleX"
      });
    }
    lastHeightRef.current = targetHeight;
  }, [query, category, displayItems.length, isOpen, hasAnyContent]);

  const animateOpen = useCallback(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const contentItems = modal.querySelectorAll(".spotlight-input-row, .spotlight-categories, .spotlight-content");
    const surface = modal.querySelector(".spotlight-surface");

    const panelWidth = Math.min(680, window.innerWidth - 48);
    const panelX = (window.innerWidth - panelWidth) / 2;
    const panelY = window.innerHeight * 0.13;

    setIsAnimating(true);
    gsap.killTweensOf([modal, contentItems]);
    if (surface) gsap.killTweensOf(surface);

    gsap.set(contentItems, { autoAlpha: 0, y: -4, filter: "blur(4px)" });

    const initialRadius = hasAnyContent ? 24 : 30;

    gsap.set(modal, {
      position: "fixed",
      left: 0,
      top: 0,
      x: panelX,
      y: panelY,
      width: panelWidth,
      borderRadius: initialRadius,
      pointerEvents: "auto",
      overflow: "hidden",
    });
    if (surface) {
      gsap.set(surface, { borderRadius: initialRadius });
    }

    // Dynamic transform origin matching trigger search box
    let originX = "50%";
    let originY = "-20px";
    const trigger = document.querySelector(".search-box") || document.getElementById("spotlight-trigger");
    if (trigger) {
      const triggerRect = trigger.getBoundingClientRect();
      const relativeX = triggerRect.left + triggerRect.width / 2 - panelX;
      const relativeY = triggerRect.top + triggerRect.height / 2 - panelY;
      originX = `${(relativeX / panelWidth * 100).toFixed(1)}%`;
      originY = `${relativeY.toFixed(1)}px`;
    }
    modal.style.transformOrigin = `${originX} ${originY}`;

    // Elastic springy materialization from trigger with dynamic jelly scale
    gsap.timeline({ onComplete: () => setIsAnimating(false) })
      .fromTo(modal,
        { opacity: 0, scaleX: 0.9, scaleY: 0.78, y: panelY - 14 },
        { opacity: 1, scaleX: 1, scaleY: 1, y: panelY, duration: 0.45, ease: "back.out(1.8)" }
      )
      .to(contentItems, { autoAlpha: 1, y: 0, filter: "blur(0px)", stagger: 0.012, duration: 0.16, ease: "power2.out" }, "-=0.22");

    setTimeout(() => inputRef.current?.focus(), 60);
  }, [hasAnyContent]);

  const animateClose = useCallback(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const contentItems = modal.querySelectorAll(".spotlight-input-row, .spotlight-categories, .spotlight-content");

    const panelWidth = Math.min(680, window.innerWidth - 48);
    const panelX = (window.innerWidth - panelWidth) / 2;
    const panelY = window.innerHeight * 0.13;

    setIsAnimating(true);
    gsap.killTweensOf([modal, contentItems]);

    // Quick fade-out content items
    gsap.to(contentItems, { autoAlpha: 0, y: -4, filter: "blur(4px)", duration: 0.16, ease: "power2.in" });

    // Dynamic transform origin matching trigger search box on close
    let originX = "50%";
    let originY = "-20px";
    const trigger = document.querySelector(".search-box") || document.getElementById("spotlight-trigger");
    if (trigger) {
      const triggerRect = trigger.getBoundingClientRect();
      const relativeX = triggerRect.left + triggerRect.width / 2 - panelX;
      const relativeY = triggerRect.top + triggerRect.height / 2 - panelY;
      originX = `${(relativeX / panelWidth * 100).toFixed(1)}%`;
      originY = `${relativeY.toFixed(1)}px`;
    }
    modal.style.transformOrigin = `${originX} ${originY}`;

    // Symmetric spring close
    gsap.to(modal, {
      opacity: 0,
      scaleX: 0.9,
      scaleY: 0.78,
      y: panelY - 14,
      duration: 0.35,
      ease: "back.in(1.5)",
      pointerEvents: "none",
      onComplete: () => {
        setIsAnimating(false);
        setMounted(false);
      },
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
    } else if (mounted) {
      animateClose();
    }
  }, [isOpen, mounted, animateClose]);

  useEffect(() => {
    if (mounted && isOpen) {
      requestAnimationFrame(() => animateOpen());
    }
  }, [mounted, isOpen, animateOpen]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        isOpen ? onClose() : document.dispatchEvent(new CustomEvent("open-spotlight"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      const modal = modalRef.current;
      const trigger = document.getElementById("spotlight-trigger");
      if (modal && !modal.contains(e.target as Node) && !trigger?.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("pointerdown", onClickOutside);
    return () => window.removeEventListener("pointerdown", onClickOutside);
  }, [isOpen, onClose]);

  if (!mounted) return null;

  return (
    <div className="spotlight-modal" ref={modalRef} style={{ opacity: 0, pointerEvents: "none" }}>
      <LumiGlassSurface className="spotlight-surface" preset="popover" interactive={false} style={{ display: "flex", flexDirection: "column", overflow: "hidden", maxHeight: `calc(100vh - ${window.innerHeight * 0.13 + 24}px)` }}>
        <div className="spotlight-input-row">
          <Search size={22} className="spotlight-icon" />
          <input
            ref={inputRef}
            className="spotlight-input"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="搜索或打开文件..."
          />
          {query && (
            <button className="spotlight-clear" onClick={() => onQueryChange("")} aria-label="清空输入">
              <X size={14} />
            </button>
          )}
          <button className="spotlight-close" onClick={onClose} aria-label="关闭搜索"><X size={18} /></button>
        </div>

        <div className="spotlight-categories">
          <button className={category === "all" ? "is-selected" : ""} onClick={() => setCategory("all")}>全部</button>
          <button className={category === "videos" ? "is-selected" : ""} onClick={() => setCategory("videos")}>视频</button>
          <button className={category === "history" ? "is-selected" : ""} onClick={() => setCategory("history")}>历史</button>
        </div>

        <div className="spotlight-content" style={{ display: hasAnyContent ? "block" : "none" }}>
          {category === "all" && !query.trim() && (
            <button className="spotlight-action" onClick={() => { onClose(); onChooseFile(); }}>
              <FolderOpen size={20} /> 打开本地视频文件
            </button>
          )}

          {displayItems.length > 0 && (
            <div className="spotlight-results">
              <div className="spotlight-results-header">
                {category === "history" ? "继续播放" : "匹配的最近视频"}
              </div>
              {displayItems.slice(0, 6).map((item) => (
                <SearchResult key={item.id} item={item} onOpen={() => { onClose(); onResumeRecent(item); }} />
              ))}
            </div>
          )}
        </div>
      </LumiGlassSurface>
    </div>
  );
}
