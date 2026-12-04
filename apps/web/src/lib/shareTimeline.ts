import { toBlob } from "html-to-image";
import { AGENT_NAMES, type AgentKind } from "../types/agents";

export interface ShareTimelineOptions {
  sourceElement: HTMLElement;
  title: string;
  projectName?: string;
  memberKinds: AgentKind[];
}

export type ShareTimelineResult = "copied" | "downloaded";

function buildExportContainer({ sourceElement, title, projectName, memberKinds }: ShareTimelineOptions): HTMLDivElement {
  const styles = getComputedStyle(document.documentElement);
  const bgCanvas = styles.getPropertyValue("--mission-canvas").trim() || styles.getPropertyValue("--bg-canvas").trim() || "#090D18";
  const bgSurface = styles.getPropertyValue("--bg-surface").trim() || "#121722";
  const borderSubtle = styles.getPropertyValue("--border-subtle").trim() || "rgba(148,163,184,0.18)";
  const textPrimary = styles.getPropertyValue("--text-primary").trim() || "#F1F5F9";
  const textTertiary = styles.getPropertyValue("--text-tertiary").trim() || "#64748B";

  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-99999px";
  wrapper.style.top = "0";
  wrapper.style.width = "880px";
  wrapper.style.padding = "28px 32px 24px";
  wrapper.style.backgroundColor = bgCanvas;
  wrapper.style.color = textPrimary;
  wrapper.style.fontFamily = styles.fontFamily;
  wrapper.style.boxSizing = "border-box";
  wrapper.className = "ach-mission-stage";

  // Clone the global brand SVG sprite into the export tree so `<use href="#ach-brand-*">` resolves inside foreignObject.
  const sprite = document.querySelector<SVGSVGElement>('svg[data-ach-brand-sprite="true"]');
  if (sprite) {
    const spriteClone = sprite.cloneNode(true) as SVGSVGElement;
    spriteClone.style.position = "absolute";
    spriteClone.style.width = "0";
    spriteClone.style.height = "0";
    wrapper.appendChild(spriteClone);
  }

  // Header card with task metadata
  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.alignItems = "center";
  header.style.justifyContent = "space-between";
  header.style.gap = "16px";
  header.style.padding = "14px 18px";
  header.style.marginBottom = "18px";
  header.style.borderRadius = "14px";
  header.style.background = bgSurface;
  header.style.border = `1px solid ${borderSubtle}`;

  const titleWrap = document.createElement("div");
  titleWrap.style.minWidth = "0";
  const titleEl = document.createElement("div");
  titleEl.textContent = title;
  titleEl.style.fontSize = "15px";
  titleEl.style.fontWeight = "650";
  titleEl.style.color = textPrimary;
  titleWrap.appendChild(titleEl);

  const subEl = document.createElement("div");
  const membersText = memberKinds.map(kind => AGENT_NAMES[kind] ?? kind).join(" · ");
  subEl.textContent = [projectName, membersText].filter(Boolean).join("  /  ");
  subEl.style.fontSize = "11.5px";
  subEl.style.marginTop = "3px";
  subEl.style.color = textTertiary;
  titleWrap.appendChild(subEl);

  const stamp = document.createElement("div");
  stamp.textContent = new Date().toLocaleString([], { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  stamp.style.fontSize = "11px";
  stamp.style.color = textTertiary;
  stamp.style.flexShrink = "0";

  header.appendChild(titleWrap);
  header.appendChild(stamp);
  wrapper.appendChild(header);

  // Clone timeline messages and strip interactive-only buttons
  const contentClone = sourceElement.cloneNode(true) as HTMLElement;
  contentClone.style.maxWidth = "none";
  contentClone.style.margin = "0";
  contentClone.querySelectorAll("[data-share-exclude='true']").forEach(node => node.remove());
  wrapper.appendChild(contentClone);

  // Subtle footer watermark
  const footer = document.createElement("div");
  footer.style.marginTop = "20px";
  footer.style.paddingTop = "12px";
  footer.style.borderTop = `1px solid ${borderSubtle}`;
  footer.style.display = "flex";
  footer.style.justifyContent = "space-between";
  footer.style.fontSize = "11px";
  footer.style.color = textTertiary;

  const brand = document.createElement("span");
  brand.textContent = "Agent Hub · Multi-Agent Collaboration";
  const hint = document.createElement("span");
  hint.textContent = `${memberKinds.length} Agents`;
  footer.appendChild(brand);
  footer.appendChild(hint);
  wrapper.appendChild(footer);

  return wrapper;
}

function downloadBlob(blob: Blob, title: string) {
  const safeName = title.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "agent-timeline";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeName}.png`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Captures the full Agent collaboration timeline into a 2x PNG image and copies it to the clipboard.
 * Falls back to downloading the PNG when ClipboardItem image writing is unavailable.
 */
export async function shareTimelineScreenshot(options: ShareTimelineOptions): Promise<ShareTimelineResult> {
  const renderBlob = async (): Promise<Blob> => {
    const container = buildExportContainer(options);
    document.body.appendChild(container);
    try {
      const blob = await toBlob(container, {
        pixelRatio: 2,
        cacheBust: true,
      });
      if (!blob) throw new Error("生成协作主线截图失败");
      return blob;
    } finally {
      container.remove();
    }
  };

  if (typeof navigator !== "undefined" && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
    try {
      // Pass a Promise<Blob> to ClipboardItem so Safari preserves user-gesture activation during async rendering.
      const blobPromise = renderBlob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
      return "copied";
    } catch {
      const fallbackBlob = await renderBlob();
      downloadBlob(fallbackBlob, options.title);
      return "downloaded";
    }
  }

  const blob = await renderBlob();
  downloadBlob(blob, options.title);
  return "downloaded";
}
