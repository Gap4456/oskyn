# Changelog

## 1.0.5 — 2026-12-26

- Added temporary keyframes for edits on held artwork, a visible pivot during keyboard adjustments, and new arrow and star controls.

- Restored Group (Ctrl+G, Selection G and Align → Group) alongside shared-pivot multi-selection rotation. Groups support Selection resize/rotation and Ungroup with Undo; grouping requires one unlocked layer and excludes rig-bound/controller objects.

- Added Object-panel Gradient Copy/Paste: copy one vector figure’s complete gradient and fill opacity, then apply independent copies to multiple selected vector figures, fitted proportionally to their local bounds. Preserve geometry, transforms and strokes; skip locked layers; one Undo for the whole paste. Shared by desktop and mobile.

- Redesigned desktop Color Lab with a light-to-dark tone grid, visible hue spectrum and larger saturation/brightness square with a selection marker and keyboard controls. Preserve Hue through black/white and retain HEX, Custom/Project colours and None. iPhone/iPad and mobile colour inputs use their native picker.

- New sharp rectangles store four nodes. Shaper toggles are view-only; actual corner rounding adds only needed endpoints and zero rounding restores four. Rectangle Shape Tween uses virtual corner correspondence, preparing connected keyframes atomically without storing duplicate nodes in sharp endpoints. Reset also normalizes legacy editable sharp rectangles.

- Fixed direct Node-tool dragging of sharp Shaper rectangle corners: coincident endpoints on a zero-length edge move together instead of leaving a false extra corner behind. Node identities, Shape Tween, mixed node selection and Record are preserved.

- Added mixed multi-object Selection rotation with a movable shared pivot, 15° Shift snapping, centre reset, one Undo and Escape cancellation. Motion/Shape Tween preserve shared-centre rotation without changing object identities.

- Fixed animated symbols freezing when placed in ordinary or nested groups. Group members retain graphic playback modes and Movie Clip clocks; Preview/HTML export also retain grouped Movie Clip instances, independent playback and instance scripts.

- Fixed Mirror baking leaving an internal stroked seam or two disconnected contours where reflected curves should join. Clip and union use shared axis-local geometry before a single curve reconstruction; holes, paint and Undo are retained.

- Added paired Shaper / Object Edit shape switches, default Star controls, opt-in ellipse-sector controls, four-corner rectangle rounding with single/row/column/diagonal modifiers and capsule maximum, and selected-shape Reset with Undo.
- Retain Star and Rectangle drawing presets within each open project session; new ellipses remain whole and new projects reset presets. Actual node edits detach parametric controls without changing artwork; entering Node mode preserves them.
- Remember the selected colour theme locally across web and Electron launches, while project saving remains explicit.

- Simplify blocked-action notices use the shared bounded spam warning instead of stacking ordinary toasts.

- Default Fill colour is #89FF00 on desktop and mobile; creating a new project resets Fill to that colour with Fill disabled.

- Mobile only: draw circles and squares without holding Shift, and hide the stale Pen hover segment after touch input. Desktop behaviour is unchanged.

## 1.0.4 — 2026-11-25

- Gradient stop position and opacity arrows support double-clicks for a total ±50 percentage points; single clicks remain ±1 and other numeric controls are unchanged.
- Start drawing with Fill disabled and a dark Stroke; keep subsequent user paint choices. Simplify the Deform icon to a clean four-sided outline.
- Draw regular Stars without holding Shift, reorder the tool palette, and simplify the Skew icon to a plain parallelogram.
- Defaulted the desktop toolbar to two columns and added a dedicated lightweight vector Skew tool with unchanged node topology, gradients, group support and single-drag Undo.
- Added desktop Timeline edge resizing, conditional striped grip, full collapse/expansion and double-click reset without changing canvas view.
- Expanded the in-page script editor to support frame and instance scripts, large scrolling code pages, live shared edits and ActionScript-aware syntax checking.
- Updated application, mobile and Electron package metadata to 1.0.4. Project format remains version 3; rebuild `app.asar` to update Electron.

## 1.0.3 — 2026-11-20

- Added Deform frame beside Mirror: one-time curve flattening, projective corner dragging, persistent editor guides and Shape Tween for paths inside groups. Removing the frame preserves the deformed vector artwork.
- Protected incoming/outgoing Shape Tween endpoints from Simplify, optimized dense node matching and subdivision, and coalesced deformation pointer updates.
- Added opt-in cross-layer Invisibility Mask and cut-edge strokes, with recipient locked-layer immunity and consistent Preview/export behaviour. Widened the exact stroke-width field.
- Added Text → Convert to paths with local static TTF/OTF files, separate letter objects and Undo; Electron can automatically find matching installed fonts.
- Added Duplicate as unique and Duplicate with nested symbols, preserving shared references within each copied symbol graph and one-step Undo.
- Added Ctrl-click selection toggling, contrasting Node Edit group bounds and taller symbol action buttons.
- Updated application and Electron package metadata to 1.0.3. Project file format remains version 3; existing projects stay compatible. Rebuild `app.asar` to update the Electron application.

## 1.0.2 — 2026-11-19

- Added editor-only Hide/Show with a last-hidden-first-restored stack and a hidden-outline toggle.
- Added multi-object node editing and selected-anchor recording across vector objects.
- Improved node insertion, nearest-anchor picking, handle visibility and local straight-segment editing.
- Added compact Selection actions, symbol-only Preview and the None paint swatch.
- Improved desktop browser saving, selection contrast and repeated constraint notices.
- Updated the application and Electron package version to 1.0.2; project file format remains version 3.

Build your own Electron update from the repository root:

```cmd
npm.cmd --prefix desktop ci
npm.cmd --prefix desktop run build
```

The generated update is `desktop/dist/app.asar`. This repository does not include an Electron runtime or a prebuilt desktop installer. See [desktop/README.md](desktop/README.md).
