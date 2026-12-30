import React, { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import type { WifiStatus } from "../types";

export const WifiGlyph: React.FC<{
  color: string;
  size?: number;
  off?: boolean;
  signal?: number;
}> = ({ color, size = 15, off = false, signal = 100 }) => {
  const s = Math.max(0, Math.min(100, signal));
  const showLow = !off && s >= 1;
  const showMid = !off && s >= 34;
  const showTop = !off && s >= 67;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", flexShrink: 0 }}>
      <circle cx="12" cy="18.2" r="1.75" fill={color} opacity={off ? 0.4 : 1} />
      <path
        d="M8.5 14.9a5 5 0 0 1 7 0"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity={showLow ? 1 : 0.24}
      />
      <path
        d="M5.4 11.7a9.4 9.4 0 0 1 13.2 0"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity={showMid ? 1 : 0.24}
      />
      <path
        d="M2.5 8.5a13.6 13.6 0 0 1 19 0"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity={showTop ? 1 : 0.24}
      />
      {off && (
        <path
          d="M4 4l16 16"
          stroke={color}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

const LockGlyph: React.FC<{ color: string; size?: number }> = ({ color, size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ display: "block", flexShrink: 0 }}>
    <path d="M17 10V7a5 5 0 0 0-10 0v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1Zm-8 0V7a3 3 0 0 1 6 0v3H9Z" />
  </svg>
);

export const WifiPopoverWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const isLight = config.theme === "frosted-light";
  const isLiquidGlass = config.theme === "liquid-glass";

  const [closing, setClosing] = useState(false);
  const [status, setStatus] = useState<WifiStatus>({
    radio_on: true,
    connected: false,
    ssid: "",
    signal: 0,
    secured: false,
    auth: "",
    networks: [],
  });
  const [otherOpen, setOtherOpen] = useState(false);
  const [selectedSsid, setSelectedSsid] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [hiddenSsid, setHiddenSsid] = useState("");
  const [hiddenPassword, setHiddenPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mountedAtRef = useRef(Date.now());
  const scanTimersRef = useRef<number[]>([]);

  const refresh = () => {
    api
      .getWifiStatus()
      .then((s) => setStatus(s))
      .catch(() => {});
  };

  const triggerScanAndRefresh = () => {
    setScanning(true);
    api.scanWifi().catch(() => {});
    refresh();
    scanTimersRef.current.forEach((t) => window.clearTimeout(t));
    scanTimersRef.current = [
      window.setTimeout(refresh, 900),
      window.setTimeout(() => {
        refresh();
        setScanning(false);
      }, 2200),
    ];
  };

  const smoothClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("wifi-popover").catch(() => {});
    }, 140);
  };

  useEffect(() => {
    mountedAtRef.current = Date.now();
    triggerScanAndRefresh();
    const id = window.setInterval(refresh, 3500);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") smoothClose();
    };
    const onBlur = () => {
      if (Date.now() - mountedAtRef.current < 240) return;
      smoothClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.clearInterval(id);
      scanTimersRef.current.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const textColor = isLight ? "#1C1C1E" : "#FFFFFF";
  const subColor = isLight ? "rgba(28,28,30,0.62)" : "rgba(255,255,255,0.62)";
  const dividerColor = isLight ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.14)";
  const inputBg = isLight ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.12)";

  const onToggleRadio = async () => {
    const target = !status.radio_on;
    setBusy(true);
    setNotice(null);
    setStatus((s) => ({ ...s, radio_on: target, connected: target ? s.connected : false }));
    try {
      await api.setWifiRadio(target);
      window.setTimeout(refresh, 900);
    } catch (e) {
      setNotice(String(e));
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const onConnect = async (ssid: string, pass: string, hidden = false) => {
    setBusy(true);
    setNotice(lang === "id" ? "Menghubungkan…" : "Connecting…");
    try {
      await api.connectWifi(ssid, pass, hidden);
      setNotice(lang === "id" ? `Terhubung ke ${ssid}` : `Joined ${ssid}`);
      setSelectedSsid(null);
      setPassword("");
      setHiddenOpen(false);
      setHiddenSsid("");
      setHiddenPassword("");
      window.setTimeout(refresh, 1400);
    } catch (e) {
      setNotice(String(e));
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = async () => {
    setBusy(true);
    try {
      await api.disconnectWifi();
      setNotice(lang === "id" ? "Terputus" : "Disconnected");
      window.setTimeout(refresh, 700);
    } catch (e) {
      setNotice(String(e));
    } finally {
      setBusy(false);
    }
  };

  const otherNetworks = status.networks.filter((n) => !n.connected && n.ssid !== status.ssid);

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{ width: "100%", height: "100%", padding: 0 }}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={18}
        style={{
          width: "100%",
          height: "100%",
          boxShadow: isLiquidGlass
            ? "inset 0 1px 0.5px rgba(255,255,255,0.72), inset 0 -1px 0.5px rgba(255,255,255,0.22), 0 18px 46px rgba(0,0,0,0.42)"
            : "0 18px 44px rgba(0,0,0,0.4)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            padding: "13px 15px 12px",
            gap: 9,
            overflowY: "auto",
          }}
        >
          {/* Header Row: Wi-Fi + authentic macOS blue toggle */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="sf-display" style={{ fontSize: 15, fontWeight: 700, color: textColor, letterSpacing: "-0.02em" }}>
              Wi-Fi
            </span>
            <button
              onClick={onToggleRadio}
              disabled={busy}
              aria-label="Toggle Wi-Fi"
              style={{
                width: 44,
                height: 25,
                borderRadius: 999,
                padding: 2,
                border: "none",
                background: status.radio_on ? "#0A84FF" : isLight ? "rgba(0,0,0,0.2)" : "rgba(255,255,255,0.24)",
                display: "flex",
                alignItems: "center",
                justifyContent: status.radio_on ? "flex-end" : "flex-start",
                cursor: "pointer",
                transition: "background 0.2s ease",
              }}
            >
              <span
                style={{
                  width: 21,
                  height: 21,
                  borderRadius: "50%",
                  background: "#FFFFFF",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.28)",
                  transition: "transform 0.2s ease",
                }}
              />
            </button>
          </div>

          <div style={{ height: 1, background: dividerColor }} />

          {/* Preferred Network Section */}
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: subColor }}>
              {lang === "id" ? "Jaringan Pilihan" : "Preferred Network"}
            </span>
            {status.radio_on && status.connected && status.ssid ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "3px 0",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: "50%",
                      background: "#0A84FF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      boxShadow: "0 2px 8px rgba(10,132,255,0.38)",
                    }}
                  >
                    <WifiGlyph color="#FFFFFF" size={16} signal={status.signal} />
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: textColor,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {status.ssid}
                    </span>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
                  {status.secured && <LockGlyph color={subColor} size={13} />}
                  <button
                    onClick={onDisconnect}
                    disabled={busy}
                    style={{
                      border: "none",
                      borderRadius: 6,
                      padding: "2px 6px",
                      fontSize: 10.5,
                      fontWeight: 600,
                      background: isLight ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)",
                      color: subColor,
                      cursor: "pointer",
                    }}
                    title={lang === "id" ? "Putuskan" : "Disconnect"}
                  >
                    {lang === "id" ? "Putus" : "Off"}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: subColor, padding: "4px 0" }}>
                {!status.radio_on
                  ? lang === "id" ? "Wi-Fi dimatikan" : "Wi-Fi is turned off"
                  : lang === "id" ? "Belum terhubung ke jaringan" : "Not connected to a network"}
              </div>
            )}
          </div>

          <div style={{ height: 1, background: dividerColor }} />

          {/* Other Networks Expandable Section */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <button
              onClick={() => {
                setOtherOpen((v) => {
                  const next = !v;
                  if (next) triggerScanAndRefresh();
                  return next;
                });
              }}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "transparent",
                border: "none",
                padding: "2px 0",
                cursor: "pointer",
                color: textColor,
              }}
            >
              <span style={{ fontSize: 12.2, fontWeight: 700, color: subColor }}>
                {lang === "id" ? "Jaringan Lainnya" : "Other Networks"}
              </span>
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke={subColor}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  transform: otherOpen ? "rotate(90deg)" : "rotate(0deg)",
                  transition: "transform 0.18s ease",
                }}
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
            <button
              onClick={triggerScanAndRefresh}
              title={lang === "id" ? "Pindai ulang jaringan" : "Rescan networks"}
              style={{
                background: "transparent",
                border: "none",
                padding: 3,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 6,
                cursor: "pointer",
                color: subColor,
              }}
            >
              <svg
                width="12.5"
                height="12.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  animation: scanning ? "wifi-spin 0.85s linear infinite" : undefined,
                }}
              >
                <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8.2" />
                <path d="M21 3.5v4.7h-4.7" />
              </svg>
            </button>
          </div>

          {otherOpen && status.radio_on && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {otherNetworks.length === 0 ? (
                <div style={{ fontSize: 11.5, color: subColor, padding: "4px 2px" }}>
                  {lang === "id" ? "Tidak ada jaringan lain ditemukan." : "No other networks found."}
                </div>
              ) : (
                otherNetworks.map((net) => {
                  const isSel = selectedSsid === net.ssid;
                  return (
                    <div key={net.ssid} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <button
                        className="wifi-net-row"
                        onClick={() => {
                          if (!net.secured) {
                            onConnect(net.ssid, "");
                          } else {
                            setSelectedSsid(isSel ? null : net.ssid);
                            setPassword("");
                          }
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "6px 7px",
                          borderRadius: 9,
                          border: "none",
                          background: "transparent",
                          color: textColor,
                          cursor: "pointer",
                          width: "100%",
                          textAlign: "left",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: "50%",
                              background: isLight ? "rgba(0,0,0,0.09)" : "rgba(255,255,255,0.14)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            <WifiGlyph color={textColor} size={12} signal={net.signal} />
                          </span>
                          <span
                            style={{
                              fontSize: 12.4,
                              fontWeight: 500,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {net.ssid}
                          </span>
                        </div>
                        {net.secured && <LockGlyph color={subColor} size={12} />}
                      </button>

                      {isSel && (
                        <div style={{ display: "flex", gap: 5, paddingLeft: 6, paddingBottom: 4 }}>
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={lang === "id" ? "Kata sandi…" : "Password…"}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && password.length > 0) {
                                onConnect(net.ssid, password);
                              }
                            }}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              borderRadius: 8,
                              border: `1px solid ${dividerColor}`,
                              background: inputBg,
                              color: textColor,
                              fontSize: 11.8,
                              padding: "5px 8px",
                              outline: "none",
                            }}
                          />
                          <button
                            disabled={busy || password.length === 0}
                            onClick={() => onConnect(net.ssid, password)}
                            style={{
                              border: "none",
                              borderRadius: 8,
                              background: "#0A84FF",
                              color: "#FFFFFF",
                              fontSize: 11.5,
                              fontWeight: 600,
                              padding: "5px 10px",
                              cursor: "pointer",
                              opacity: busy || password.length === 0 ? 0.5 : 1,
                            }}
                          >
                            {lang === "id" ? "Sambung" : "Join"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {/* Join Other / Hidden Network */}
              <button
                className="wifi-net-row"
                onClick={() => setHiddenOpen((v) => !v)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#0A84FF",
                  fontSize: 11.8,
                  fontWeight: 600,
                  textAlign: "left",
                  padding: "5px 7px",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                {lang === "id" ? "+ Gabung Jaringan Lain…" : "+ Join Other Network…"}
              </button>

              {hiddenOpen && (
                <div style={{ display: "flex", flexDirection: "column", gap: 5, padding: "2px 6px 4px" }}>
                  <input
                    type="text"
                    value={hiddenSsid}
                    onChange={(e) => setHiddenSsid(e.target.value)}
                    placeholder={lang === "id" ? "Nama Jaringan (SSID)" : "Network Name (SSID)"}
                    style={{
                      borderRadius: 8,
                      border: `1px solid ${dividerColor}`,
                      background: inputBg,
                      color: textColor,
                      fontSize: 11.8,
                      padding: "5px 8px",
                      outline: "none",
                    }}
                  />
                  <div style={{ display: "flex", gap: 5 }}>
                    <input
                      type="password"
                      value={hiddenPassword}
                      onChange={(e) => setHiddenPassword(e.target.value)}
                      placeholder={lang === "id" ? "Sandi (opsional)" : "Password (optional)"}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        borderRadius: 8,
                        border: `1px solid ${dividerColor}`,
                        background: inputBg,
                        color: textColor,
                        fontSize: 11.8,
                        padding: "5px 8px",
                        outline: "none",
                      }}
                    />
                    <button
                      disabled={busy || !hiddenSsid.trim()}
                      onClick={() => onConnect(hiddenSsid.trim(), hiddenPassword, true)}
                      style={{
                        border: "none",
                        borderRadius: 8,
                        background: "#0A84FF",
                        color: "#FFFFFF",
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: "5px 10px",
                        cursor: "pointer",
                        opacity: busy || !hiddenSsid.trim() ? 0.5 : 1,
                      }}
                    >
                      {lang === "id" ? "Gabung" : "Join"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {notice && (
            <div style={{ fontSize: 11, color: "#0A84FF", fontWeight: 600, padding: "0 2px" }}>
              {notice}
            </div>
          )}

          <div style={{ height: 1, background: dividerColor, marginTop: "auto" }} />

          <button
            className="wifi-net-row"
            onClick={() => {
              smoothClose();
              api.runSystemAction("open-wifi-settings").catch(() => {});
            }}
            style={{
              background: "transparent",
              border: "none",
              textAlign: "left",
              color: textColor,
              fontSize: 13.2,
              fontWeight: 500,
              padding: "4px 2px",
              borderRadius: 7,
              cursor: "pointer",
            }}
          >
            {lang === "id" ? "Pengaturan Wi-Fi…" : "Wi-Fi Settings…"}
          </button>
        </div>
      </GlassSurface>

      <style>{`
        .wifi-net-row:hover {
          background: ${isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.1)"} !important;
        }
        @keyframes wifi-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
