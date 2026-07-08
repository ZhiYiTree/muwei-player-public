import { useCallback, useEffect, useRef, useState } from "react";
import { FolderOpen, Search, X } from "lucide-react";
import { gsap } from "gsap";
import { LumiGlassSurface } from "../glass";
import type { RecentMediaItem } from "../../features/storage/storageTypes";
import { formatTime } from "../../features/playback/playbackTypes";
import { useMediaPoster } from "../../features/assets/useMediaPoster";
import { springGentle } from "../../features/motion/springEasings";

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

  const animateOpen = useCallback(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const trigger = document.getElementById("spotlight-trigger");
    const contentItems = modal.querySelectorAll(".spotlight-input-row, .spotlight-action, .spotlight-results-header, .spotlight-result");

    const panelWidth = Math.min(680, window.innerWidth - 48);
    const panelX = (window.innerWidth - panelWidth) / 2;
    const panelY = window.innerHeight * 0.13;

    setIsAnimating(true);
    gsap.killTweensOf([modal, contentItems]);
    gsap.set(contentItems, { opacity: 0, y: -5, filter: "blur(6px)" });

    if (trigger) {
      const rect = trigger.getBoundingClientRect();

      gsap.set(modal, {
        position: "fixed",
        left: 0,
        top: 0,
        x: panelX,
        y: panelY,
        width: panelWidth,
        height: "auto",
        opacity: 0,
      });

      const targetHeight = modal.scrollHeight || 380;

      gsap.set(modal, {
        position: "fixed",
        left: 0,
        top: 0,
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        opacity: 1,
        pointerEvents: "auto",
        scale: 0.985,
        borderRadius: 22,
        overflow: "hidden",
        transformOrigin: `${rect.left + rect.width / 2 - panelX}px ${rect.top + rect.height / 2 - panelY}px`,
      });

      gsap.timeline({
        defaults: { overwrite: "auto" },
        onComplete: () => {
          gsap.set(modal, { height: "auto", scale: 1 });
          setIsAnimating(false);
        },
      })
        .to(modal, {
          x: panelX,
          y: panelY,
          width: panelWidth,
          height: targetHeight,
          scale: 1,
          borderRadius: 28,
          duration: 0.46,
          ease: springGentle,
        })
        .to(contentItems, {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          stagger: 0.018,
          duration: 0.18,
          ease: "power2.out",
        }, "-=0.2");
    } else {
      gsap.set(modal, {
        position: "fixed",
        left: 0,
        top: 0,
        x: panelX,
        y: panelY,
        width: panelWidth,
        borderRadius: 26,
        pointerEvents: "auto",
        overflow: "hidden",
      });
      gsap.timeline({ onComplete: () => setIsAnimating(false) })
        .fromTo(modal, { opacity: 0, scale: 0.94, y: panelY - 8 }, { opacity: 1, scale: 1, y: panelY, duration: 0.34, ease: springGentle })
        .to(contentItems, { opacity: 1, y: 0, filter: "blur(0px)", stagger: 0.018, duration: 0.18, ease: "power2.out" }, "-=0.13");
    }

    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);

  const animateClose = useCallback(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const trigger = document.getElementById("spotlight-trigger");
    const contentItems = modal.querySelectorAll(".spotlight-input-row, .spotlight-action, .spotlight-results-header, .spotlight-result");

    setIsAnimating(true);
    gsap.killTweensOf([modal, contentItems]);
    gsap.to(contentItems, { opacity: 0, y: -3, filter: "blur(5px)", duration: 0.1, ease: "power2.in", overwrite: "auto" });

    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      gsap.to(modal, {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        borderRadius: 22,
        opacity: 0,
        scale: 0.985,
        duration: 0.26,
        ease: springGentle,
        pointerEvents: "none",
        onComplete: () => {
          setIsAnimating(false);
          setMounted(false);
        },
      });
    } else {
      gsap.to(modal, {
        opacity: 0,
        scale: 0.95,
        duration: 0.18,
        ease: "power2.in",
        pointerEvents: "none",
        onComplete: () => {
          setIsAnimating(false);
          setMounted(false);
        },
      });
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
    } else if (mounted) {
      animateClose();
    }
  }, [isOpen, mounted, animateClose]);

  // Run the open animation after mounting
  useEffect(() => {
    if (mounted && isOpen) {
      // Let React paint the DOM, then animate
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

  // Click outside to close — but don't block scrolling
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
          <Search size={24} className="spotlight-icon" />
          <input
            ref={inputRef}
            className="spotlight-input"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="搜索或打开文件..."
          />
          <button className="spotlight-close" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="spotlight-content">
          <button className="spotlight-action" onClick={() => { onClose(); onChooseFile(); }}>
            <FolderOpen size={20} /> 打开本地视频文件
          </button>

          {filteredItems.length > 0 && (
            <div className="spotlight-results">
              <div className="spotlight-results-header">最近播放</div>
              {filteredItems.slice(0, 6).map((item) => (
                <SearchResult key={item.id} item={item} onOpen={() => { onClose(); onResumeRecent(item); }} />
              ))}
            </div>
          )}
        </div>
      </LumiGlassSurface>
    </div>
  );
}
