import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { WorkflowNodeType } from "../../types/workflow";
import {
  NodeTypeOption,
  WORKFLOW_NODE_TYPE_OPTIONS,
} from "./nodeTypeConfig";

interface RadialNodeMenuProps {
  open: boolean;
  anchor: { x: number; y: number } | null;
  onSelectType: (type: WorkflowNodeType) => void;
  onClose: () => void;
}

const MENU_RADIUS = 112;
const ITEM_SIZE = 74;
const VIEWPORT_PADDING = MENU_RADIUS + ITEM_SIZE / 2 + 16;

export function RadialNodeMenu({
  open,
  anchor,
  onSelectType,
  onClose,
}: RadialNodeMenuProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const focusTimer = window.setTimeout(() => {
      itemRefs.current[0]?.focus();
    }, 10);
    return () => window.clearTimeout(focusTimer);
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const count = WORKFLOW_NODE_TYPE_OPTIONS.length;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => {
          const next = (prev + 1) % count;
          itemRefs.current[next]?.focus();
          return next;
        });
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) => {
          const next = (prev - 1 + count) % count;
          itemRefs.current[next]?.focus();
          return next;
        });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const clampedCenter = useMemo(() => {
    const rawX = anchor?.x ?? window.innerWidth / 2;
    const rawY = anchor?.y ?? window.innerHeight / 2;
    const maxX = Math.max(VIEWPORT_PADDING, window.innerWidth - VIEWPORT_PADDING);
    const maxY = Math.max(
      VIEWPORT_PADDING,
      window.innerHeight - VIEWPORT_PADDING,
    );
    return {
      x: Math.min(Math.max(rawX, VIEWPORT_PADDING), maxX),
      y: Math.min(Math.max(rawY, VIEWPORT_PADDING), maxY),
    };
  }, [anchor]);

  if (!open) return null;

  const activeOption: NodeTypeOption =
    WORKFLOW_NODE_TYPE_OPTIONS[activeIndex] ?? WORKFLOW_NODE_TYPE_OPTIONS[0];
  const outerSize = (MENU_RADIUS + ITEM_SIZE / 2) * 2 + 24;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141917]/20 dark:bg-black/45 backdrop-blur-[1.5px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onAuxClick={(e) => {
        if (e.button === 1 && e.target === e.currentTarget) {
          e.preventDefault();
          onClose();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        role="menu"
        aria-label="Add workflow node"
        data-testid="radial-node-menu"
        className="fixed"
        style={{
          left: `${clampedCenter.x}px`,
          top: `${clampedCenter.y}px`,
          width: `${outerSize}px`,
          height: `${outerSize}px`,
          transform: "translate(-50%, -50%)",
        }}
      >
        {/* Subtle architectural compass ring */}
        <svg
          width={outerSize}
          height={outerSize}
          viewBox={`0 0 ${outerSize} ${outerSize}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <circle
            cx={outerSize / 2}
            cy={outerSize / 2}
            r={MENU_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeDasharray="4 4"
            strokeWidth="1.25"
            className="text-[#AEB5AA] dark:text-[#3A414D]"
          />
          <circle
            cx={outerSize / 2}
            cy={outerSize / 2}
            r={54}
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            className="text-[#D9DDD6] dark:text-[#2D323B]"
          />
        </svg>

        {/* Radial Node Type Buttons */}
        {WORKFLOW_NODE_TYPE_OPTIONS.map((option, index) => {
          const angle =
            -Math.PI / 2 + (index * 2 * Math.PI) / WORKFLOW_NODE_TYPE_OPTIONS.length;
          const x = outerSize / 2 + Math.cos(angle) * MENU_RADIUS;
          const y = outerSize / 2 + Math.sin(angle) * MENU_RADIUS;
          const Icon = option.icon;
          const isActive = index === activeIndex;

          return (
            <button
              key={option.type}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              type="button"
              role="menuitem"
              aria-label={`Add ${option.label} node`}
              onMouseEnter={() => setActiveIndex(index)}
              onFocus={() => setActiveIndex(index)}
              onClick={() => onSelectType(option.type)}
              style={{
                left: `${x}px`,
                top: `${y}px`,
                width: `${ITEM_SIZE}px`,
                height: `${ITEM_SIZE}px`,
                transform: "translate(-50%, -50%)",
              }}
              className={`absolute rounded-full border flex flex-col items-center justify-center gap-1 text-center transition-all duration-150 focus:outline-none cursor-pointer ${
                isActive
                  ? `bg-white dark:bg-[#1E2228] ${option.accentBorder} scale-110 shadow-md ring-4 ring-[#0F52BA]/10 dark:ring-[#5CA3FF]/15`
                  : "bg-white/95 dark:bg-[#181B1F]/95 border-[#D9DDD6] dark:border-[#2D323B] hover:scale-105 shadow-sm"
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center ${option.accentBg} ${option.accentText}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="text-[10.5px] font-semibold leading-none text-[#141917] dark:text-[#EAECEF] whitespace-nowrap">
                {option.shortLabel}
              </span>
            </button>
          );
        })}

        {/* Center Hub: Preview active node type + Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close radial node menu"
          style={{
            left: "50%",
            top: "50%",
            width: "92px",
            height: "92px",
            transform: "translate(-50%, -50%)",
          }}
          className="absolute rounded-full border border-[#D9DDD6] dark:border-[#2D323B] bg-white dark:bg-[#181B1F] shadow-sm hover:bg-[#F6F7F5] dark:hover:bg-[#21252B] transition-colors flex flex-col items-center justify-center px-2 text-center cursor-pointer"
        >
          <span
            className={`text-[11px] font-semibold leading-tight font-display ${activeOption.accentText}`}
          >
            {activeOption.label}
          </span>
          <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] text-[#5B645E] dark:text-[#8E96A0]">
            <X className="w-2.5 h-2.5" />
            Cancel
          </span>
        </button>

        {/* Bottom Contextual Description Strip */}
        <div
          style={{
            left: "50%",
            top: `${outerSize + 10}px`,
            transform: "translateX(-50%)",
          }}
          className="absolute w-64 text-center px-3 py-1.5 rounded-md border border-[#D9DDD6] dark:border-[#2D323B] bg-white/95 dark:bg-[#181B1F]/95 text-[11px] text-[#5B645E] dark:text-[#8E96A0] pointer-events-none"
        >
          <span className="font-semibold text-[#141917] dark:text-[#EAECEF]">
            {activeOption.label}:
          </span>{" "}
          {activeOption.description}
        </div>
      </div>
    </div>
  );
}
