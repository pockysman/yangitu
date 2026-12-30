import React, { useEffect, useRef, useState } from "react";
import {
  Calculator,
  Clipboard,
  FileText,
  Search,
  Sparkles,
  Zap,
} from "lucide-react";
import { api, onSpotlightCategory } from "../api";
import { AppIcon } from "../components/AppIcon";
import { GlassSurface } from "../components/GlassSurface";
import { useYangituConfig, useStateTick, useWindowContext } from "../hooks/useYangitu";
import { tr } from "../i18n";
import type { SpotlightResult } from "../types";

const CATEGORIES: { id: string; label: string; hint: string }[] = [
  { id: "all", label: "All", hint: "" },
  { id: "apps", label: "Apps", hint: "Ctrl+1" },
  { id: "files", label: "Files", hint: "Ctrl+2" },
  { id: "actions", label: "Actions", hint: "Ctrl+3" },
  { id: "clipboard", label: "Clipboard", hint: "Ctrl+4" },
];

export const SpotlightWindow: React.FC = () => {
  const ctx = useWindowContext();
  const tick = useStateTick();
  const { config } = useYangituConfig(tick?.dominant_rgb ?? ctx?.dominant_rgb);
  const lang = config.language || "en";
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [results, setResults] = useState<SpotlightResult[]>([]);
  const [selected, setSelected] = useState(0);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
    const unlistenP = onSpotlightCategory((cat) => {
      setClosing(false);
      setCategory(cat);
      setQuery("");
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    });
    const onFocus = () => {
      setClosing(false);
      setTimeout(() => inputRef.current?.focus(), 25);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      unlistenP.then((u) => u());
    };
  }, []);

  useEffect(() => {
    let active = true;
    const t = window.setTimeout(() => {
      api
        .querySpotlight(query, category)
        .then((res) => {
          if (!active) return;
          setResults(res);
          setSelected(0);
        })
        .catch(() => {});
    }, 55);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [query, category]);

  const hide = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      api.hideWindowByLabel("spotlight").catch(() => {});
      setClosing(false);
    }, 155);
  };

  const execute = async (item: SpotlightResult | undefined) => {
    if (!item) return;
    if (item.kind === "calc" || item.kind === "clipboard") {
      await api.copyText(item.payload).catch(() => {});
      setCopiedBanner(`Copied: ${item.payload}`);
      setTimeout(() => {
        setCopiedBanner(null);
        hide();
      }, 450);
      return;
    }
    if (item.kind === "app" || item.kind === "file") {
      await api.launchApp(item.payload, []).catch(() => {});
      hide();
      return;
    }
    if (item.kind === "action") {
      await api.runSystemAction(item.payload).catch(() => {});
      if (item.payload !== "settings") hide();
      else hide();
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      hide();
      return;
    }
    if (e.ctrlKey && ["1", "2", "3", "4"].includes(e.key)) {
      e.preventDefault();
      const map: Record<string, string> = {
        "1": "apps",
        "2": "files",
        "3": "actions",
        "4": "clipboard",
      };
      setCategory(map[e.key]);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(Math.max(0, results.length - 1), s + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(0, s - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(results[selected]);
    }
  };

  const calcHit = results.find((r) => r.kind === "calc");
  const listItems = calcHit ? results.filter((r) => r.kind !== "calc") : results;

  const renderLeading = (item: SpotlightResult) => {
    if (item.kind === "app") {
      return <AppIcon name={item.title} path={item.payload} size={30} />;
    }
    const iconBox: React.CSSProperties = {
      width: 30,
      height: 30,
      borderRadius: 9,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    };
    if (item.kind === "file") {
      return (
        <div style={{ ...iconBox, background: "rgba(10,132,255,0.2)", color: "#64D2FF" }}>
          <FileText size={16} />
        </div>
      );
    }
    if (item.kind === "clipboard") {
      return (
        <div style={{ ...iconBox, background: "rgba(191,90,242,0.22)", color: "#DA8FFF" }}>
          <Clipboard size={15} />
        </div>
      );
    }
    return (
      <div style={{ ...iconBox, background: "rgba(255,159,10,0.22)", color: "#FFD60A" }}>
        <Zap size={15} />
      </div>
    );
  };

  return (
    <div
      className={closing ? "anim-win-close" : "anim-pop-in"}
      style={{
        width: "100%",
        height: "100%",
        padding: 0,
      }}
      onKeyDown={onKeyDown}
    >
      <GlassSurface
        ctx={ctx}
        elevated
        borderRadius={24}
        style={{
          width: "100%",
          height: "100%",
          boxShadow:
            "inset 0 1px 0.5px var(--glass-border-top), inset 0 -1px 0.5px var(--glass-border-bottom), inset 1px 0 0.5px rgba(255,255,255,0.18), inset -1px 0 0.5px rgba(255,255,255,0.12)",
        }}
      >
        <div
          style={{
            height: "100%",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Search Input Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "16px 20px 12px 20px",
              borderBottom: "1px solid var(--separator)",
            }}
          >
            <Search size={21} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(lang, "sp.placeholder")}
              autoFocus
              style={{
                flex: 1,
                fontSize: 19,
                fontWeight: 500,
                background: "transparent",
                border: "none",
                color: "var(--text-primary)",
                letterSpacing: "-0.015em",
              }}
            />
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                padding: "3px 7px",
                borderRadius: 6,
                background: "var(--tile-bg)",
                color: "var(--text-muted)",
              }}
            >
              Esc
            </span>
          </div>

          {/* Tahoe Category Pills */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "9px 18px",
              borderBottom: "1px solid var(--separator)",
            }}
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setCategory(cat.id);
                  inputRef.current?.focus();
                }}
                className={`glass-pill-btn ${category === cat.id ? "active" : ""}`}
                style={{ fontSize: 11.5, padding: "4px 11px" }}
              >
                <span>{cat.label}</span>
                {cat.hint && (
                  <span style={{ fontSize: 9.5, opacity: 0.65 }}>{cat.hint}</span>
                )}
              </button>
            ))}
          </div>

          {copiedBanner && (
            <div
              style={{
                margin: "8px 16px 0",
                padding: "7px 12px",
                borderRadius: 10,
                background: "rgba(48,209,88,0.22)",
                border: "1px solid rgba(48,209,88,0.4)",
                fontSize: 12,
                fontWeight: 600,
                color: "#7CFF9B",
              }}
            >
              {copiedBanner}
            </div>
          )}

          {/* Calculator / Unit Conversion Hero Banner */}
          {calcHit && (
            <div
              onClick={() => execute(calcHit)}
              style={{
                margin: "10px 14px 4px",
                padding: "12px 16px",
                borderRadius: 16,
                background: "rgba(10, 132, 255, 0.2)",
                border: "1px solid rgba(10, 132, 255, 0.45)",
                display: "flex",
                alignItems: "center",
                gap: 14,
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 11,
                  background: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                }}
              >
                <Calculator size={20} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
                  {calcHit.title}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                  {calcHit.subtitle}
                </div>
              </div>
              <Sparkles size={16} color="#64D2FF" />
            </div>
          )}

          {/* Results List */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "8px 12px 12px",
              display: "flex",
              flexDirection: "column",
              gap: 3,
            }}
          >
            {listItems.length === 0 && !calcHit ? (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  color: "var(--text-muted)",
                  fontSize: 13,
                }}
              >
                <Search size={28} opacity={0.35} />
                <div>No results for “{query}”</div>
              </div>
            ) : (
              listItems.map((item, idx) => {
                const actualIdx = calcHit ? idx + 1 : idx;
                const isSel = selected === actualIdx;
                return (
                  <div
                    key={item.id}
                    onMouseEnter={() => setSelected(actualIdx)}
                    onClick={() => execute(item)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "8px 12px",
                      borderRadius: 12,
                      cursor: "pointer",
                      background: isSel ? "var(--accent)" : "transparent",
                      color: isSel ? "#FFFFFF" : "var(--text-primary)",
                      transition: "background 0.1s ease",
                    }}
                  >
                    {renderLeading(item)}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.title}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          opacity: isSel ? 0.85 : 0.6,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        textTransform: "uppercase",
                        opacity: isSel ? 0.85 : 0.42,
                        letterSpacing: "0.04em",
                      }}
                    >
                      {item.kind}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer hint */}
          <div
            style={{
              padding: "8px 18px",
              borderTop: "1px solid var(--separator)",
              display: "flex",
              justifyContent: "space-between",
              fontSize: 10.5,
              color: "var(--text-muted)",
            }}
          >
            <span>↑↓ Navigate • ↵ Open / Copy • Ctrl+1–4 Filter</span>
            <span>{config.spotlight.hotkey}</span>
          </div>
        </div>
      </GlassSurface>
    </div>
  );
};
