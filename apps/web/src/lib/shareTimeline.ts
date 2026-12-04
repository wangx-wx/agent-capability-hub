import { toBlob } from "html-to-image";
import { AGENT_NAMES, type AgentKind } from "../types/agents";

export interface ShareTimelineOptions {
  sourceElement: HTMLElement;
  title: string;
  projectName?: string;
  memberKinds: AgentKind[];
}

export type ShareTimelineResult = "copied" | "downloaded";

/**
 * Replaces `<svg><use href="#ach-brand-*" /></svg>` inside the cloned export subtree with
 * self-contained lightweight inline SVG marks (no duplicate document IDs and no heavy Gaussian blur filters).
 */
function inlineBrandIconsForExport(root: HTMLElement) {
  const uses = root.querySelectorAll<SVGUseElement>('use[href^="#ach-brand-"]');
  uses.forEach(useEl => {
    const href = useEl.getAttribute("href") ?? "";
    const parentSvg = useEl.closest("svg");
    if (!parentSvg) return;

    if (href === "#ach-brand-codex") {
      parentSvg.setAttribute("viewBox", "2 2 20 20");
      parentSvg.innerHTML =
        '<path fill="#6D7CFF" d="M9.064 3.344a4.578 4.578 0 012.285-.312c1 .115 1.891.54 2.673 1.275.01.01.024.017.037.021a.09.09 0 00.043 0 4.55 4.55 0 013.046.275l.047.022.116.057a4.581 4.581 0 012.188 2.399c.209.51.313 1.041.315 1.595a4.24 4.24 0 01-.134 1.223.123.123 0 00.03.115c.594.607.988 1.33 1.183 2.17.289 1.425-.007 2.71-.887 3.854l-.136.166a4.548 4.548 0 01-2.201 1.388.123.123 0 00-.081.076c-.191.551-.383 1.023-.74 1.494-.9 1.187-2.222 1.846-3.711 1.838-1.187-.006-2.239-.44-3.157-1.302a.107.107 0 00-.105-.024c-.388.125-.78.143-1.204.138a4.441 4.441 0 01-1.945-.466 4.544 4.544 0 01-1.61-1.335c-.152-.202-.303-.392-.414-.617a5.81 5.81 0 01-.37-.961 4.582 4.582 0 01-.014-2.298.124.124 0 00.006-.056.085.085 0 00-.027-.048 4.467 4.467 0 01-1.034-1.651 3.896 3.896 0 01-.251-1.192 5.189 5.189 0 01.141-1.6c.337-1.112.982-1.985 1.933-2.618.212-.141.413-.251.601-.33.215-.089.43-.164.646-.227a.098.098 0 00.065-.066 4.51 4.51 0 01.829-1.615 4.535 4.535 0 011.837-1.388zm3.482 10.565a.637.637 0 000 1.272h3.636a.637.637 0 100-1.272h-3.636zM8.462 9.23a.637.637 0 00-1.106.631l1.272 2.224-1.266 2.136a.636.636 0 101.095.649l1.454-2.455a.636.636 0 00.005-.64L8.462 9.23z"/>';
    } else if (href === "#ach-brand-claude") {
      parentSvg.setAttribute("viewBox", "0 0 24 24");
      parentSvg.innerHTML =
        '<path fill="#D97757" d="M4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z"/>';
    } else if (href === "#ach-brand-antigravity") {
      parentSvg.setAttribute("viewBox", "0 0 24 24");
      parentSvg.innerHTML =
        '<path fill="#3186FF" d="M19.94 20.59c1.09.82 2.73.27 1.23-1.23C16.67 15 17.62 3 12.03 3S7.39 15 2.89 19.36c-1.64 1.64.14 2.05 1.23 1.23c4.23-2.86 3.95-7.91 7.91-7.91s3.68 5.05 7.91 7.91"/>';
    } else if (href === "#ach-brand-pi") {
      parentSvg.setAttribute("viewBox", "140 140 520 520");
      parentSvg.innerHTML =
        '<path fill="#F09082" d="M165.29 165.29H517.36V400H400V282.65H165.29Z"/>' +
        '<path fill="#4D9ABF" d="M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z"/>' +
        '<path fill="#F1BE58" d="M517.36 400H634.72V634.72H517.36Z"/>';
    }
  });
}

function buildExportStage({ sourceElement, title, projectName, memberKinds }: ShareTimelineOptions): {
  host: HTMLDivElement;
  card: HTMLDivElement;
} {
  const styles = getComputedStyle(document.documentElement);
  const bgCanvas = styles.getPropertyValue("--mission-canvas").trim() || styles.getPropertyValue("--bg-canvas").trim() || "#090D18";
  const bgSurface = styles.getPropertyValue("--bg-surface").trim() || "#121722";
  const borderSubtle = styles.getPropertyValue("--border-subtle").trim() || "rgba(148,163,184,0.18)";
  const textPrimary = styles.getPropertyValue("--text-primary").trim() || "#F1F5F9";
  const textTertiary = styles.getPropertyValue("--text-tertiary").trim() || "#64748B";

  // Zero-size clipped host prevents viewport scroll shifts or giant off-screen GPU layers.
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.top = "0";
  host.style.left = "0";
  host.style.width = "0";
  host.style.height = "0";
  host.style.overflow = "hidden";
  host.style.pointerEvents = "none";
  host.style.opacity = "0";
  host.style.zIndex = "-1";

  const card = document.createElement("div");
  card.style.width = "880px";
  card.style.padding = "28px 32px 24px";
  card.style.backgroundColor = bgCanvas;
  card.style.color = textPrimary;
  card.style.fontFamily = styles.fontFamily;
  card.style.boxSizing = "border-box";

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
  card.appendChild(header);

  const contentClone = sourceElement.cloneNode(true) as HTMLElement;
  contentClone.style.maxWidth = "none";
  contentClone.style.margin = "0";
  contentClone.querySelectorAll("[data-share-exclude='true']").forEach(node => node.remove());
  inlineBrandIconsForExport(contentClone);
  card.appendChild(contentClone);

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
  card.appendChild(footer);

  host.appendChild(card);
  return { host, card };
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
 * Captures the full Agent collaboration timeline into a crisp PNG image and copies it to the clipboard.
 * Falls back to downloading the PNG when ClipboardItem image writing is unavailable.
 */
export async function shareTimelineScreenshot(options: ShareTimelineOptions): Promise<ShareTimelineResult> {
  const renderOnce = async (): Promise<Blob> => {
    const { host, card } = buildExportStage(options);
    document.body.appendChild(host);
    try {
      const blob = await toBlob(card, {
        pixelRatio: Math.min(window.devicePixelRatio || 2, 2),
        cacheBust: false,
        skipAutoScale: true,
      });
      if (!blob) throw new Error("生成协作主线截图失败");
      return blob;
    } finally {
      host.remove();
    }
  };

  const blobPromise = renderOnce();

  if (typeof navigator !== "undefined" && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
      return "copied";
    } catch {
      const blob = await blobPromise;
      downloadBlob(blob, options.title);
      return "downloaded";
    }
  }

  const blob = await blobPromise;
  downloadBlob(blob, options.title);
  return "downloaded";
}
