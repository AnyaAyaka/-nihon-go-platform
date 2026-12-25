'use client'

import { useEffect, useState } from "react";

// ホーム画面に追加できるようにする。
// Androidは案内を出す。iPhoneは共有ボタンからなので、文章で伝える。
export default function InstallApp() {
  const [prompt, setPrompt] = useState<any>(null);
  const [ios, setIos] = useState(false);
  const [hide, setHide] = useState(true);

  useEffect(() => {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    // ストアのアプリの中では「ホーム画面に追加」の案内は出さない
    const inStoreApp = (() => {
      const cap = (window as any).Capacitor;
      const p = cap && typeof cap.getPlatform === "function" ? cap.getPlatform() : "web";
      return p === "ios" || p === "android";
    })();
    // どのページでも、アプリの中だけの見た目（時計と重ならない余白など）を効かせる
    if (inStoreApp) document.documentElement.classList.add("ng-native");
    const standalone =
      inStoreApp ||
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    if (standalone) return;

    let dismissed = false;
    try { dismissed = localStorage.getItem("ng-install-hidden") === "1"; } catch (e) {}
    if (dismissed) return;

    const onLearnerPage = location.pathname.startsWith("/my");
    if (!onLearnerPage) return;

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) { setIos(true); setHide(false); return; }

    const h = (e: any) => { e.preventDefault(); setPrompt(e); setHide(false); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  function close() {
    setHide(true);
    try { localStorage.setItem("ng-install-hidden", "1"); } catch (e) {}
  }

  if (hide) return null;

  return (
    <div style={{
      position: "fixed", left: 12, right: 12, bottom: 12, zIndex: 9999, margin: "0 auto",
      maxWidth: 420, background: "#FFFFFF", border: "1px solid #D9DEDB",
      borderTop: "3px solid #1C2226", borderRadius: 10, padding: "14px 16px",
      boxShadow: "0 10px 30px rgba(20,30,40,.18)", fontSize: 14, lineHeight: 1.7,
      fontFamily: '"Zen Kaku Gothic New","Hiragino Sans",system-ui,sans-serif', color: "#1C2226",
    }}>
      <button onClick={close} aria-label="Close" style={{
        float: "right", border: 0, background: "none", cursor: "pointer", color: "#5D6970", fontSize: 12,
      }}>Close</button>
      <strong style={{ display: "block", marginBottom: 4 }}>Add this to your home screen</strong>
      {ios ? (
        <span>Tap the share button below, then “Add to Home Screen”, and it opens like an app.</span>
      ) : (
        <>
          <span>Open it straight from the icon, like any other app.</span>
          <div style={{ marginTop: 10 }}>
            <button onClick={async () => { await prompt?.prompt?.(); close(); }} style={{
              font: "inherit", fontWeight: 700, background: "#1C2226", color: "#fff",
              border: 0, borderRadius: 6, padding: "9px 18px", cursor: "pointer",
            }}>Add</button>
          </div>
        </>
      )}
    </div>
  );
}
