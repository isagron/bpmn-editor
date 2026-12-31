# Design Spec — Modern Workflow Builder UI

## 1. Visual Direction
Inspired by **n8n**, **Linear**, **Retool Workflows**, and **React Flow Pro Workflow Editor**:
- Calm, neutral **Zinc** surface hierarchy with a single **Indigo** primary accent.
- Clean typography using **Inter** (`400`, `500`, `600`).
- BPMN 2.0 is strictly the serialization format; the canvas UI uses modern workflow cards, pills, and compact nodes rather than classic BPMN circles/diamonds.

---

## 2. Design Tokens (CSS Variables)

All colors are defined as semantic CSS variables in `src/editor/styles.css` under `.bpmn-editor` (light) and `.bpmn-editor.dark` (dark):

| Token | Light | Dark | Usage |
| :--- | :--- | :--- | :--- |
| `--canvas-bg` | `#fafafa` (zinc-50) | `#09090b` (zinc-950) | React Flow canvas background |
| `--canvas-dot` | `#d4d4d8` (zinc-300) | `#27272a` (zinc-800) | Subtle dot-grid pattern |
| `--surface` | `#ffffff` | `#111114` | Cards, floating controls, sheets |
| `--surface-subtle` | `#f4f4f5` (zinc-100) | `#18181b` (zinc-900) | Inputs, secondary pills, hover surfaces |
| `--border` | `#e4e4e7` (zinc-200) | `#27272a` (zinc-800) | 1px card/panel borders |
| `--border-hover` | `#d4d4d8` (zinc-300) | `#3f3f46` (zinc-700) | Hover border emphasis |
| `--text-primary` | `#09090b` (zinc-950) | `#fafafa` (zinc-50) | Primary labels & headings |
| `--text-secondary` | `#52525b` (zinc-600) | `#a1a1aa` (zinc-400) | Subtitles, descriptions |
| `--text-muted` | `#71717a` (zinc-500) | `#71717a` (zinc-500) | Hints, placeholders, shortcuts |
| `--accent` | `#4f46e5` (indigo-600) | `#6366f1` (indigo-500) | Primary accent, selection rings, CTA |
| `--accent-soft` | `#eef2ff` (indigo-50) | `rgba(99,102,241,0.16)` | Soft accent badge fill |
| `--node-start` | `#10b981` (emerald-500) | `#34d399` (emerald-400) | Start event accent |
| `--node-end` | `#f43f5e` (rose-500) | `#fb7185` (rose-400) | End event accent |
| `--node-service` | `#4f46e5` (indigo-600) | `#818cf8` (indigo-400) | Service task accent |
| `--node-decision` | `#f59e0b` (amber-500) | `#fbbf24` (amber-400) | Exclusive gateway accent |
| `--node-parallel` | `#0ea5e9` (sky-500) | `#38bdf8` (sky-400) | Parallel gateway accent |
| `--node-router` | `#d946ef` (fuchsia-500) | `#e879f9` (fuchsia-400) | Multi Router (inclusive gateway) accent |
| `--node-user` | `#0d9488` (teal-600) | `#2dd4bf` (teal-400) | User task accent |
| `--node-catch` | `#ea580c` (orange-600) | `#fb923c` (orange-400) | Timer, Schedule and Message (intermediate catch) event accent, and Event-Based Gateway |
| `--edge-stroke` | `#a1a1aa` (zinc-400) | `#52525b` (zinc-600) | Default smooth-step edge |
| `--danger` | `#e11d48` (rose-600) | `#fb7185` (rose-400) | Error state & validation |
| `--dependency` | `#0891b2` (cyan-600) | `#22d3ee` (cyan-400) | Glow of elements linked to the selected field |
| `--exec-progress` | `#4f46e5` (indigo-600) | `#818cf8` (indigo-400) | In-progress workflow and element state |
| `--exec-waiting` | `#d97706` (amber-600) | `#fbbf24` (amber-400) | Waiting or paused execution state |
| `--exec-completed` | `#059669` (emerald-600) | `#34d399` (emerald-400) | Completed execution state |
| `--exec-failed` | `#e11d48` (rose-600) | `#fb7185` (rose-400) | Failed execution state |
| `--exec-terminated` | `#52525b` (zinc-600) | `#a1a1aa` (zinc-400) | Terminated workflow state |
| `--exec-path` | `#4f46e5` (indigo-600) | `#818cf8` (indigo-400) | Taken sequence-flow stroke in execution mode |
| `--exec-iteration` | `#0f766e` (teal-700) | `#2dd4bf` (teal-400) | Iteration count badge |
| `--exec-retry` | `#c2410c` (orange-700) | `#fb923c` (orange-400) | Retry count badge |

---

## 3. Node Anatomy

### 3.1 Service Task Card (`240px` wide)
- **Container**: `w-[240px] rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-sm` with a `3px` left colored accent bar (`--node-service`).
- **Left Icon Badge**: `h-9 w-9 rounded-lg` soft-tinted icon container with `lucide-react` `Cog` / `Cpu` icon.
- **Body**:
  - Title: `text-[13px] font-medium` (element `name`, fallback `"Service Task"`).
  - Subtitle: `text-[11px] text-[var(--text-secondary)] truncate` showing `Service task · <id>`.
- **Handles**: The left (`target`) handle is a small round dot, hidden by default and revealed on hover or while connecting. Each outgoing (`source`) handle is a `22px` round button with a plus icon, shown on hover and selection. Clicking it opens a searchable menu of palette categories and elements, and the chosen element is added on that side, already connected. Dragging from it connects to an existing element.

### 3.2 Start & End Event Pills
- **Shape**: Compact `rounded-full` pill (`h-10 px-3.5`) with `1px` border and soft shadow.
- **Start**: Emerald icon badge (`Play` icon) + `"Start"` (or custom `name`), right `source` handle only.
- **End**: Rose icon badge (`Flag` icon) + `"End"` (or custom `name`), left `target` handle only.

### 3.3 Gateway Nodes (Decision / Parallel)
- **Shape**: Compact `rounded-xl` card (`min-w-[148px] px-3 py-2.5`) with a thin top/left accent, colored icon badge, and two-line compact header:
  - **Exclusive Gateway**: Amber badge with `GitBranch` icon, label `"Decision"` (or custom `name`) + muted type tag `"Exclusive"`.
  - **Parallel Gateway**: Sky badge with `GitFork` icon, label `"Parallel"` (or custom `name`) + muted type tag `"Parallel"`.

---

## 4. Interaction States

| State | Visual Treatment |
| :--- | :--- |
| **Default** | `1px solid var(--border)`, subtle `shadow-xs` (`0 1px 2px rgba(0,0,0,0.04)`). |
| **Hover** | Border shifts to `--border-hover`, slightly elevated `shadow-md`, connection handles fade in (`opacity: 1`). |
| **Selected** | `border-[var(--accent)]` + `ring-2 ring-[var(--accent)]/25`, handles visible. |
| **Error** | `border-[var(--danger)]` + subtle rose ring + compact inline error icon (e.g. invalid/duplicate ID or validation error). Clicking the icon opens a popover listing the element's errors. |
| **Linked** | `2px` `--dependency` outline outside the border with a soft glow, shown while a linked input or output is selected. |

---

## 5. Edges & Default Flows
- **Path**: `getSmoothStepPath({ borderRadius: 12 })` with `1.75px` neutral stroke (`--edge-stroke`), highlighted in `--accent` on hover or selection.
- **Labels**:
  - Condition expression or edge name rendered in a compact rounded pill (`rounded-full`).
  - Default flow rendered with a subtle `"default"` pill badge.
- **Default Flow Control**: On flows out of an Exclusive Gateway or an inclusive fork, a compact **Set default** button appears at the midpoint (below the label, if any) on hover or selection. Selecting the gateway shows it on each of its flows. On the default flow the button reads **Remove default**.

---

## 6. Application Chrome & Micro-Animations
- **Top Bar (`h-12`)**: Brand mark, inline-editable Process Name, `Cmd+K` quick-add button, New, Import, Export, and Light/Dark theme toggle.
- **Collapsible Left Palette**: Search input, categorized element cards with icon + title + short description, draggable onto the canvas (and click-to-add), smoothly collapsible via toggle button.
- **Command Palette (`Cmd+K` / `Ctrl+K`)**: Centered modal with instant search to add any node onto the canvas center or run canvas actions.
- **Right Properties Sheet**: Slides in smoothly (`framer-motion`) when an element is selected (or shows Process settings via header/deselect), with grouped sections, clean form controls, and inline validation messages.
- **Bottom-Left Floating Controls**: Rounded pill bar containing Zoom Out, Zoom In, Fit View, Snap-to-Grid, Undo, and Redo. Bottom-Right MiniMap styled with matching `--surface` and `--border` tokens.
- **Micro-Animations**: `framer-motion` spring entrance for nodes (`scale: 0.96 -> 1`, `opacity: 0 -> 1`) and slide transition for the right properties sheet and command palette.

---

## 7. Execution Mode

Execution mode keeps the same node cards, pills, gateway shapes, names, flow labels, conditions, and default-flow pills as editor mode. Overlay marks sit on top of that picture.

- **Workflow badge**: Canvas overlay, not a toolbar. One rounded pill with a state icon and the host label, or the default label of the state. No badge until the host sets a state. `inProgress` may spin; `prefers-reduced-motion` turns the spin off.
- **Element state**: Small icon on the element with an accessible name: In progress, Waiting, Completed, Failed. Unmarked elements stay unchanged. Do not rely on color alone.
- **Iteration badge**: Loop count in `--exec-iteration`, shown from 2.
- **Retry badge**: Retry count in `--exec-retry`, shown from 1. Visually distinct from iteration.
- **Path stroke**: Taken sequence flows use `--exec-path`, distinct from default zinc, hover, and selection. Untaken flows stay as they are. Elements get no extra path style.
- **Execution chrome**: Pan, zoom, fit view, and minimap stay. Palette, toolbar, properties panel, command palette, snap-to-grid, undo, redo, validation marks, host state badges, field lists, link glow, action menus, connection handles, the `+` button, and default-flow controls are hidden.
