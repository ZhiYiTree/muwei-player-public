import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, FolderOpen, RotateCcw } from "lucide-react";
import { LumiGlassButton, LumiGlassSurface } from "../components/glass";

type Props = {
  children: ReactNode;
};

type State = {
  error: Error | null;
};

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    try {
      sessionStorage.setItem("lumi:last-crash", JSON.stringify({
        message: error.message,
        stack: error.stack,
        componentStack: info.componentStack,
        at: new Date().toISOString(),
      }));
    } catch {
      // Crash reporting should never block recovery UI.
    }
  }

  private reload = () => window.location.reload();

  private resetAndReload = () => {
    try {
      localStorage.removeItem("lumi:prefs");
      sessionStorage.removeItem("lumi:last-crash");
    } catch {
      // Storage may be unavailable.
    }
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="boot-recovery">
        <LumiGlassSurface className="boot-recovery__panel" preset="popover" lowCost>
          <span className="boot-recovery__mark"><AlertTriangle size={32} /></span>
          <span className="boot-recovery__eyebrow">LUMI RECOVERY</span>
          <h1>启动时遇到问题</h1>
          <p>界面没有正确完成加载。可以先重新打开；如果仍然失败，就恢复默认偏好后再进入。</p>
          <div className="boot-recovery__actions">
            <LumiGlassButton onClick={this.reload}><RotateCcw size={18} />重新打开</LumiGlassButton>
            <LumiGlassButton onClick={this.resetAndReload}><FolderOpen size={18} />恢复默认偏好</LumiGlassButton>
          </div>
        </LumiGlassSurface>
      </main>
    );
  }
}
