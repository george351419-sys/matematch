import {useCallback, useEffect, useRef, useState} from 'react';
import './pwa.css';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>;
};

function standingsStandalone(): boolean {
  const nav = navigator as Navigator & {standalone?: boolean};
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isAndroidOrDesktopChromium(): boolean {
  return /android|chrome|edg/i.test(navigator.userAgent);
}

let registering: Promise<ServiceWorkerRegistration | null> | null = null;

function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  if (!registering) {
    const swUrl = new URL('sw.js', document.baseURI);
    registering = navigator.serviceWorker
      .register(swUrl, {scope: './', updateViaCache: 'none'})
      .catch(() => null);
  }
  return registering;
}

/** 桌面/主屏幕应用的安装引导、新版本提示与离线状态条。 */
export default function PwaLayer() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const reloading = useRef(false);
  const registration = useRef<ServiceWorkerRegistration | null>(null);

  const standalone = standingsStandalone();
  const installable = !installed && !standalone && (installPrompt !== null || isIOS() || isAndroidOrDesktopChromium());

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPanelOpen(false);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let cancelled = false;

    navigator.serviceWorker?.addEventListener('controllerchange', () => {
      if (!reloading.current) return;
      window.location.reload();
    });

    registerServiceWorker().then((reg) => {
      if (cancelled || !reg) return;
      registration.current = reg;
      if (reg.waiting && navigator.serviceWorker.controller) setUpdateReady(true);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) setUpdateReady(true);
        });
      });
    });

    const check = () => {
      if (document.visibilityState === 'visible') registration.current?.update().catch(() => undefined);
    };
    const timer = window.setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    const waiting = registration.current?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    reloading.current = true;
    waiting.postMessage({type: 'SKIP_WAITING'});
  }, []);

  const startInstall = useCallback(async () => {
    if (!installPrompt) {
      setPanelOpen(true);
      return;
    }
    try {
      await installPrompt.prompt();
      const {outcome} = await installPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalled(true);
        setPanelOpen(false);
      } else {
        // 浏览器这次没有安装，仍给出手动添加的路径
        setPanelOpen(true);
      }
    } catch (error) {
      // 部分浏览器不给系统弹窗，退回到图文指引
      setPanelOpen(true);
    }
    setInstallPrompt(null);
  }, [installPrompt]);

  return (
    <>
      {offline && (
        <div className="pwa-offline" role="status">
          当前离线 · 排盘与本地基础报告仍可生成，AI 解读需要联网。
        </div>
      )}

      {updateReady && (
        <div className="pwa-update" role="status">
          <p>合笺有新版本，已准备好。</p>
          <button type="button" onClick={applyUpdate}>重新载入</button>
        </div>
      )}

      {installable && !dismissed && (
        <>
          {panelOpen && (
            <div className="pwa-panel" role="dialog" aria-label="添加到桌面">
              <div className="pwa-panel-head">
                <span>把合笺放到桌面</span>
                <button type="button" aria-label="关闭" onClick={() => setPanelOpen(false)}>×</button>
              </div>
              {isIOS() && !installPrompt ? (
                <ol>
                  <li>用 Safari 打开本页，点工具栏的「分享」。</li>
                  <li>在菜单里选「添加到主屏幕」。</li>
                  <li>确认名称后点「添加」，桌面会出现「合笺」图标。</li>
                </ol>
              ) : installPrompt ? (
                <p>安装后从桌面直接打开，独立窗口运行，断网也能排盘。</p>
              ) : (
                <p>在 Chrome 或 Edge 的地址栏右侧点「安装」图标，也可以从浏览器菜单选择「安装合笺」。</p>
              )}
              <div className="pwa-panel-actions">
                {installPrompt && <button type="button" className="pwa-primary" onClick={startInstall}>安装到桌面</button>}
                <button type="button" className="pwa-ghost" onClick={() => { setPanelOpen(false); setDismissed(true); }}>以后再说</button>
              </div>
            </div>
          )}
          <button type="button" className="pwa-pill" onClick={() => (installPrompt ? startInstall() : setPanelOpen((open) => !open))}>
            <span className="pwa-pill-icon" aria-hidden="true">＋</span>
            {installPrompt ? '添加到桌面' : '装到手机桌面'}
          </button>
        </>
      )}
    </>
  );
}
