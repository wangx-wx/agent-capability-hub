import { Bot } from "lucide-react";
import type { AgentKind } from "../types/agents";
import { cn } from "./ui";

export interface AgentVisualTheme {
  colorVar: string;
  softVar: string;
  borderVar: string;
  accentBarStyle: { background: string; boxShadow: string };
}

export const AGENT_VISUAL_THEMES: Record<AgentKind, AgentVisualTheme> = {
  codex: {
    colorVar: "var(--agent-codex)",
    softVar: "var(--agent-codex-soft)",
    borderVar: "var(--agent-codex-border)",
    accentBarStyle: { background: "var(--agent-codex)", boxShadow: "0 0 12px var(--agent-codex)" },
  },
  claude: {
    colorVar: "var(--agent-claude)",
    softVar: "var(--agent-claude-soft)",
    borderVar: "var(--agent-claude-border)",
    accentBarStyle: { background: "var(--agent-claude)", boxShadow: "0 0 12px var(--agent-claude)" },
  },
  antigravity: {
    colorVar: "var(--agent-antigravity)",
    softVar: "var(--agent-antigravity-soft)",
    borderVar: "var(--agent-antigravity-border)",
    accentBarStyle: { background: "var(--agent-antigravity)", boxShadow: "0 0 12px var(--agent-antigravity)" },
  },
  pi: {
    colorVar: "var(--agent-pi)",
    softVar: "var(--agent-pi-soft)",
    borderVar: "var(--agent-pi-border)",
    accentBarStyle: { background: "var(--agent-pi)", boxShadow: "0 0 12px var(--agent-pi)" },
  },
};

export function isAgentKind(value: string): value is AgentKind {
  return value === "codex" || value === "claude" || value === "antigravity" || value === "pi";
}

/**
 * Global hidden SVG sprite defining official colorful brand marks for all 4 coding agents.
 * Mount once per page so `<use href="#ach-brand-*" />` avoids duplicate mask/filter ID collisions.
 */
export function AgentBrandSprite() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      data-ach-brand-sprite="true"
      className="absolute w-0 h-0 overflow-hidden pointer-events-none"
    >
      <defs>
        <linearGradient id="ach-codex-grad" gradientUnits="userSpaceOnUse" x1="12" x2="12" y1="3" y2="21">
          <stop stopColor="#B1A7FF" />
          <stop offset="0.5" stopColor="#7A9DFF" />
          <stop offset="1" stopColor="#3941FF" />
        </linearGradient>

        <mask id="ach-ag-mask" height="23" maskUnits="userSpaceOnUse" width="24" x="0" y="1">
          <path
            d="M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z"
            fill="#fff"
          />
        </mask>
        <filter id="ach-ag-f1" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="17.587" width="19.838" x="-3.288" y="-11.917"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="1.117" /></filter>
        <filter id="ach-ag-f2" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="38.565" width="38.9" x="4.251" y="-13.493"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="5.4" /></filter>
        <filter id="ach-ag-f3" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="36.517" width="40.955" x="-21.889" y="-10.592"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="4.591" /></filter>
        <filter id="ach-ag-f5" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="36.595" width="36.632" x="-19.099" y="-10.278"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="4.591" /></filter>
        <filter id="ach-ag-f6" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="34.087" width="33.533" x=".981" y="8.758"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="4.363" /></filter>
        <filter id="ach-ag-f7" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="35.276" width="35.978" x="-6.143" y="-21.659"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="3.954" /></filter>
        <filter id="ach-ag-f8" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="46.523" width="45.114" x="-11.96" y="-.46"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="3.531" /></filter>
        <filter id="ach-ag-f9" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="24.054" width="25.094" x="10.485" y=".58"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="3.159" /></filter>
        <filter id="ach-ag-f10" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="30.007" width="33.508" x="5.833" y="-12.467"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="2.669" /></filter>
        <filter id="ach-ag-f11" colorInterpolationFilters="sRGB" filterUnits="userSpaceOnUse" height="26.151" width="22.194" x="-8.355" y="-8.876"><feFlood floodOpacity="0" result="bg" /><feBlend in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="3.303" /></filter>
      </defs>

      <symbol id="ach-brand-codex" viewBox="2 2 20 20">
        <path
          d="M9.064 3.344a4.578 4.578 0 012.285-.312c1 .115 1.891.54 2.673 1.275.01.01.024.017.037.021a.09.09 0 00.043 0 4.55 4.55 0 013.046.275l.047.022.116.057a4.581 4.581 0 012.188 2.399c.209.51.313 1.041.315 1.595a4.24 4.24 0 01-.134 1.223.123.123 0 00.03.115c.594.607.988 1.33 1.183 2.17.289 1.425-.007 2.71-.887 3.854l-.136.166a4.548 4.548 0 01-2.201 1.388.123.123 0 00-.081.076c-.191.551-.383 1.023-.74 1.494-.9 1.187-2.222 1.846-3.711 1.838-1.187-.006-2.239-.44-3.157-1.302a.107.107 0 00-.105-.024c-.388.125-.78.143-1.204.138a4.441 4.441 0 01-1.945-.466 4.544 4.544 0 01-1.61-1.335c-.152-.202-.303-.392-.414-.617a5.81 5.81 0 01-.37-.961 4.582 4.582 0 01-.014-2.298.124.124 0 00.006-.056.085.085 0 00-.027-.048 4.467 4.467 0 01-1.034-1.651 3.896 3.896 0 01-.251-1.192 5.189 5.189 0 01.141-1.6c.337-1.112.982-1.985 1.933-2.618.212-.141.413-.251.601-.33.215-.089.43-.164.646-.227a.098.098 0 00.065-.066 4.51 4.51 0 01.829-1.615 4.535 4.535 0 011.837-1.388zm3.482 10.565a.637.637 0 000 1.272h3.636a.637.637 0 100-1.272h-3.636zM8.462 9.23a.637.637 0 00-1.106.631l1.272 2.224-1.266 2.136a.636.636 0 101.095.649l1.454-2.455a.636.636 0 00.005-.64L8.462 9.23z"
          fill="url(#ach-codex-grad)"
        />
      </symbol>

      <symbol id="ach-brand-claude" viewBox="0 0 24 24">
        <path
          fill="#D97757"
          d="M4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z"
        />
      </symbol>

      <symbol id="ach-brand-antigravity" viewBox="0 0 24 24">
        <g mask="url(#ach-ag-mask)">
          <g filter="url(#ach-ag-f1)"><path d="M-1.018-3.992c-.408 3.591 2.686 6.89 6.91 7.37 4.225.48 7.98-2.043 8.387-5.633.408-3.59-2.686-6.89-6.91-7.37-4.225-.479-7.98 2.043-8.387 5.633z" fill="#FFE432" /></g>
          <g filter="url(#ach-ag-f2)"><path d="M15.269 7.747c1.058 4.557 5.691 7.374 10.348 6.293 4.657-1.082 7.575-5.653 6.516-10.21-1.058-4.556-5.691-7.374-10.348-6.292-4.657 1.082-7.575 5.653-6.516 10.21z" fill="#FC413D" /></g>
          <g filter="url(#ach-ag-f3)"><path d="M-12.443 10.804c1.338 4.703 7.36 7.11 13.453 5.378 6.092-1.733 9.947-6.95 8.61-11.652C8.282-.173 2.26-2.58-3.833-.848-9.925.884-13.78 6.1-12.443 10.804z" fill="#00B95C" /></g>
          <g filter="url(#ach-ag-f5)"><path d="M-7.608 14.703c3.352 3.424 9.126 3.208 12.896-.483 3.77-3.69 4.108-9.459.756-12.883C2.69-2.087-3.083-1.871-6.853 1.82c-3.77 3.69-4.108 9.458-.755 12.883z" fill="#00B95C" /></g>
          <g filter="url(#ach-ag-f6)"><path d="M9.932 27.617c1.04 4.482 5.384 7.303 9.7 6.3 4.316-1.002 6.971-5.448 5.93-9.93-1.04-4.483-5.384-7.304-9.7-6.301-4.316 1.002-6.971 5.448-5.93 9.93z" fill="#3186FF" /></g>
          <g filter="url(#ach-ag-f7)"><path d="M2.572-8.185C.392-3.329 2.778 2.472 7.9 4.771c5.122 2.3 11.042.227 13.222-4.63 2.18-4.855-.205-10.656-5.327-12.955-5.122-2.3-11.042-.227-13.222 4.63z" fill="#FBBC04" /></g>
          <g filter="url(#ach-ag-f8)"><path d="M-3.267 38.686c-5.277-2.072 3.742-19.117 5.984-24.83 2.243-5.712 8.34-8.664 13.616-6.592 5.278 2.071 11.533 13.482 9.29 19.195-2.242 5.713-23.613 14.298-28.89 12.227z" fill="#3186FF" /></g>
          <g filter="url(#ach-ag-f9)"><path d="M28.71 17.471c-1.413 1.649-5.1.808-8.236-1.878-3.135-2.687-4.531-6.201-3.118-7.85 1.412-1.649 5.1-.808 8.235 1.878s4.532 6.2 3.119 7.85z" fill="#749BFF" /></g>
          <g filter="url(#ach-ag-f10)"><path d="M18.163 9.077c5.81 3.93 12.502 4.19 14.946.577 2.443-3.612-.287-9.727-6.098-13.658-5.81-3.931-12.502-4.19-14.946-.577-2.443 3.612.287 9.727 6.098 13.658z" fill="#FC413D" /></g>
          <g filter="url(#ach-ag-f11)"><path d="M-.915 2.684c-1.44 3.473-.97 6.967 1.05 7.804 2.02.837 4.824-1.3 6.264-4.772 1.44-3.473.97-6.967-1.05-7.804-2.02-.837-4.824 1.3-6.264 4.772z" fill="#FFEE48" /></g>
        </g>
      </symbol>

      <symbol id="ach-brand-pi" viewBox="140 140 520 520">
        <path fill="#F09082" d="M165.29 165.29H517.36V400H400V282.65H165.29Z" />
        <path fill="#4D9ABF" d="M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z" />
        <path fill="#F1BE58" d="M517.36 400H634.72V634.72H517.36Z" />
      </symbol>
    </svg>
  );
}

export function AgentBrandIcon({ kind, size = 15, className }: { kind: string; size?: number; className?: string }) {
  if (!isAgentKind(kind)) {
    return <Bot size={size} className={cn("shrink-0 text-[var(--primary)]", className)} aria-hidden="true" />;
  }
  return (
    <svg width={size} height={size} className={cn("block shrink-0", className)} aria-hidden="true">
      <use href={`#ach-brand-${kind}`} />
    </svg>
  );
}

export function AgentAvatar({
  kind,
  size = "md",
  className,
}: {
  kind: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const dims = size === "xs"
    ? { box: "w-[18px] h-[18px] rounded-[6px]", icon: 12 }
    : size === "sm"
      ? { box: "w-5 h-5 rounded-[6px]", icon: 13 }
      : { box: "w-7 h-7 rounded-[9px]", icon: 17 };
  const borderColor = isAgentKind(kind) ? AGENT_VISUAL_THEMES[kind].borderVar : "var(--border-subtle)";

  return (
    <span
      style={{ borderColor }}
      className={cn(
        "inline-grid place-items-center shrink-0 bg-[var(--bg-elevated)] border shadow-[var(--shadow-xs)]",
        dims.box,
        className,
      )}
    >
      <AgentBrandIcon kind={kind} size={dims.icon} />
    </span>
  );
}

export function AgentMentionChip({ kind, prefix = "@", className }: { kind: string; prefix?: string; className?: string }) {
  const theme = isAgentKind(kind) ? AGENT_VISUAL_THEMES[kind] : null;
  return (
    <span
      style={theme ? { color: theme.colorVar, background: theme.softVar, borderColor: theme.borderVar } : undefined}
      className={cn(
        "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] font-mono font-medium",
        !theme && "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
        className,
      )}
    >
      <AgentBrandIcon kind={kind} size={11} />
      <span>{prefix}{kind}</span>
    </span>
  );
}
