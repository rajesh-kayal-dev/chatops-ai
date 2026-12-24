"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Folder,
  Briefcase,
  Code2,
  Compass,
  Cpu,
  Database,
  FileText,
  Flame,
  Globe,
  Heart,
  Home,
  Layers,
  Lightbulb,
  MapPin,
  Music,
  Palette,
  Plane,
  Rocket,
  Search,
  Shield,
  Sparkles,
  Star,
  Terminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Project, ProjectMemory } from "./types";

export const PROJECT_COLORS = [
  "#82817b",
  "#e06b34",
  "#d99b26",
  "#4c9f70",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
] as const;

export const PROJECT_ICONS: { id: string; label: string; Icon: LucideIcon }[] = [
  { id: "folder", label: "Folder", Icon: Folder },
  { id: "briefcase", label: "Work", Icon: Briefcase },
  { id: "code", label: "Code", Icon: Code2 },
  { id: "terminal", label: "Terminal", Icon: Terminal },
  { id: "cpu", label: "Compute", Icon: Cpu },
  { id: "database", label: "Database", Icon: Database },
  { id: "layers", label: "Layers", Icon: Layers },
  { id: "rocket", label: "Launch", Icon: Rocket },
  { id: "plane", label: "Travel", Icon: Plane },
  { id: "mappin", label: "Location", Icon: MapPin },
  { id: "compass", label: "Explore", Icon: Compass },
  { id: "globe", label: "Web", Icon: Globe },
  { id: "file", label: "Notes", Icon: FileText },
  { id: "palette", label: "Design", Icon: Palette },
  { id: "sparkles", label: "AI", Icon: Sparkles },
  { id: "flame", label: "Focus", Icon: Flame },
  { id: "star", label: "Star", Icon: Star },
  { id: "heart", label: "Personal", Icon: Heart },
  { id: "home", label: "Home", Icon: Home },
  { id: "music", label: "Media", Icon: Music },
  { id: "shield", label: "Security", Icon: Shield },
  { id: "wrench", label: "Tools", Icon: Wrench },
  { id: "lightbulb", label: "Ideas", Icon: Lightbulb },
  { id: "search", label: "Research", Icon: Search },
];

export function getProjectIcon(iconId?: string): LucideIcon {
  return PROJECT_ICONS.find((item) => item.id === iconId)?.Icon ?? Folder;
}

interface CreateProjectModalProps {
  open: boolean;
  editingProject?: Project | null;
  onClose: () => void;
  onSave: (data: { name: string; iconId: string; color: string; memory: ProjectMemory }) => void;
}

export function CreateProjectModal({
  open,
  editingProject,
  onClose,
  onSave,
}: CreateProjectModalProps) {
  const [name, setName] = useState("");
  const [iconId, setIconId] = useState("folder");
  const [color, setColor] = useState<string>(PROJECT_COLORS[0]);
  const [memory, setMemory] = useState<ProjectMemory>("default");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [iconQuery, setIconQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(editingProject?.name ?? "");
    setIconId(editingProject?.iconId ?? "folder");
    setColor(editingProject?.color ?? PROJECT_COLORS[0]);
    setMemory(editingProject?.memory ?? "default");
    setPickerOpen(false);
    setIconQuery("");
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open, editingProject]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pickerOpen) setPickerOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, pickerOpen, onClose]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return PROJECT_ICONS;
    return PROJECT_ICONS.filter((item) => item.label.toLowerCase().includes(q));
  }, [iconQuery]);

  if (!open) return null;

  const ActiveIcon = getProjectIcon(iconId);
  const trimmed = name.trim();

  return (
    <div
      className="project-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="project-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
      >
        <header className="project-modal-header">
          <h2 id="project-modal-title">
            {editingProject ? "Edit project" : "Create project"}
          </h2>
          <button
            type="button"
            className="project-modal-close"
            aria-label="Close project modal"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!trimmed) return;
            onSave({ name: trimmed.slice(0, 80), iconId, color, memory });
            onClose();
          }}
        >
          <label className="project-modal-label" htmlFor="project-name-input">
            Project name
          </label>
          <div className="project-input-wrap">
            <div className="project-input-shell">
              <button
                type="button"
                className="project-icon-trigger"
                aria-label="Choose project icon and color"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen((v) => !v)}
              >
                <ActiveIcon size={16} style={{ color }} />
              </button>
              <input
                ref={inputRef}
                id="project-name-input"
                type="text"
                placeholder="Copenhagen Trip"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            {pickerOpen && (
              <div className="project-icon-popover" role="dialog" aria-label="Project icon picker">
                <div className="project-icon-search">
                  <Search size={13} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search icons"
                    aria-label="Search icons"
                    value={iconQuery}
                    onChange={(e) => setIconQuery(e.target.value)}
                  />
                </div>
                <div className="project-color-row" role="radiogroup" aria-label="Project color">
                  {PROJECT_COLORS.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      className={`project-color-swatch ${color === swatch ? "is-selected" : ""}`}
                      style={{ backgroundColor: swatch }}
                      aria-label={`Select color ${swatch}`}
                      aria-checked={color === swatch}
                      role="radio"
                      onClick={() => setColor(swatch)}
                    />
                  ))}
                </div>
                <div className="project-icon-grid">
                  {filteredIcons.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      className={`project-icon-cell ${iconId === id ? "is-selected" : ""}`}
                      aria-label={label}
                      title={label}
                      onClick={() => {
                        setIconId(id);
                        setPickerOpen(false);
                      }}
                    >
                      <Icon size={15} style={{ color: iconId === id ? color : undefined }} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="project-memory-banner">
            <Lightbulb size={14} aria-hidden="true" />
            <span>
              Projects keep chats, files, and custom instructions organized in one place.
            </span>
          </div>

          <footer className="project-modal-footer">
            <label className="project-memory-select-wrap">
              <span className="visually-hidden">Project memory</span>
              <select
                aria-label="Project memory"
                className="project-memory-select"
                value={memory}
                onChange={(e) => setMemory(e.target.value as ProjectMemory)}
              >
                <option value="default">Default memory</option>
                <option value="isolated">Project-only memory</option>
                <option value="shared">Shared workspace memory</option>
              </select>
            </label>
            <button
              type="submit"
              className="btn-light project-create-btn"
              disabled={!trimmed}
            >
              {editingProject ? "Save project" : "Create project"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
