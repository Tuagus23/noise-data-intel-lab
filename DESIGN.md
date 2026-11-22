---
name: Meja Ukur
description: A bright teal workbench for tracing Intel Lab temperature filtering experiments.
colors:
  paper: "#f3f8f6"
  surface: "#ffffff"
  control-surface: "#edf5f2"
  surface-tint: "#e9f4f0"
  ink: "#173b36"
  muted: "#4c6963"
  soft-ink: "#637d77"
  teal: "#126e63"
  teal-deep: "#0c514a"
  teal-pale: "#dcefe9"
  amber: "#a4591e"
  amber-pale: "#f8ecdd"
  blue: "#4d6095"
  signal-reference: "#166e63"
  signal-noisy: "#c77729"
  signal-average: "#258e83"
  rule: "#c6d7d2"
  rule-light: "#e1eae7"
  danger: "#a43c39"
  success: "#17684f"
  focus-ring: "#d58030"
typography:
  display:
    fontFamily: 'Figtree Variable, "Segoe UI", sans-serif'
    fontSize: "clamp(38px, 4.3vw, 58px)"
    fontWeight: 670
    lineHeight: 1.07
    letterSpacing: "-0.045em"
  headline:
    fontFamily: 'Figtree Variable, "Segoe UI", sans-serif'
    fontSize: "clamp(27px, 3vw, 36px)"
    fontWeight: 660
    lineHeight: 1.2
    letterSpacing: "-0.035em"
  body:
    fontFamily: 'Figtree Variable, "Segoe UI", sans-serif'
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: '"tnum" 1'
  label:
    fontFamily: 'Figtree Variable, "Segoe UI", sans-serif'
    fontSize: "11px"
    fontWeight: 680
rounded:
  sm: "7px"
  md: "8px"
  lg: "12px"
  xl: "16px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "36px"
components:
  button-primary:
    backgroundColor: "{colors.teal}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "{colors.teal-deep}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.teal-deep}"
    rounded: "{rounded.md}"
    padding: "0 14px"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 9px"
    typography: "{typography.body}"
  signal-bench:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "21px 22px 18px"
  control-bench:
    backgroundColor: "{colors.control-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  navigation-link:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    height: "68px"
  sample-rail-stage:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "0"
    padding: "0"
---

# Design System: Meja Ukur

## Overview

**Creative North Star: "The Teal Measurement Bench"**

Meja Ukur is a bright digital measurement bench for learning how temperature signals change through processing. A pale cool-green canvas, white plotting surfaces, dark green ink, and teal scale marks keep the dashboard calm and legible while giving the live signal and selected sample a clear visual home.

The interface treats each experiment as a connected trace. The selected grid sample can be followed from its closest valid raw reading and time offset through the preprocessed reference, one shared noise value, both filter outputs, and evaluation. Dense values and controls sit in compact work surfaces; generous gaps between sections keep the longer explanation readable. Motion is brief and explanatory, and all animation and smooth scrolling yield to reduced-motion preferences.

**Key Characteristics:**
- Bright, light-first measurement workspace with pale green page and control surfaces.
- Teal identifies the bench and clean reference; amber and blue distinguish noise and filter states.
- The signal chart, sample rail, parameter controls, and evaluation stay visually connected.

## Colors

The palette uses cool, low-contrast green neutrals around one saturated teal, with amber and blue reserved for data meaning.

### Primary
- **Bench Teal** (teal with deeper and pale companions): interactive emphasis, links, the clean reference, active rail nodes, and the main action.

### Secondary
- **Measurement Amber** (amber and noisy-signal tokens): raw-reading markers, rejected-value alerts, and the noisy series.

### Tertiary
- **Filter Blue** (blue): the Butterworth series and its comparison marker.
- **Signal Green-Teal** (signal-average): the Moving Average series, distinct from the reference line.

### Neutral
- **Cool Paper** (paper): the full-page canvas.
- **White Surface** (surface): plots, tables, and input fields.
- **Control Tint** (control-surface): the parameter bench.
- **Dark Green Ink** (ink): headings and primary values.
- **Muted Green Ink** (muted and soft-ink): supporting labels and explanatory copy.
- **Green Rules** (rule and rule-light): panel outlines, dividers, and chart gridlines.

**The Signal Color Rule.** Keep one stable color per signal: reference is teal, noisy is amber, Moving Average is green-teal, and Butterworth is blue; amber also marks raw points and rejected-value alerts.

## Typography

**Display Font:** Figtree Variable (with Segoe UI and sans-serif fallbacks)
**Body Font:** Figtree Variable (with Segoe UI and sans-serif fallbacks)
**Label/Mono Font:** Labels use Figtree Variable; measurements use tabular numerals.

**Character:** One variable sans family keeps explanations and controls feeling like parts of the same instrument. Tight, sturdy headings establish hierarchy; tabular figures make readings and metric comparisons easier to scan.

### Hierarchy
- **Display** (weight 670, responsive 38–58px, line-height 1.07): the opening statement; use compact line breaks and teal emphasis for the processing phrase.
- **Headline** (weight 660, responsive 27–36px, line-height 1.2): section headings and the workbench title.
- **Body** (weight 400, 15px, line-height 1.55): explanations, with longer copy capped around 64–68ch.
- **Label** (weight 620–700, usually 10–13px): controls, chart legends, navigation, and compact readings.

## Layout

The desktop canvas centers content in a 1320px maximum-width shell. The main workbench pairs a wider signal surface with a narrower parameter surface; at tablet widths the two-column ratio tightens, and at 760px and below they stack with the signal first and controls after it. At 400px and below, the control fields become one column. Keep charts fluid inside their surfaces; wide data tables may scroll within their own container.

The sample rail is a six-stage, horizontal chronology on desktop: closest valid raw reading, its temporal offset, clean grid reference, shared noisy value, Moving Average, Butterworth, and evaluation. The raw reading is nearest by timestamp, so its displayed offset must make clear that it does not always coincide with the grid time. On mobile, the same rail becomes one vertical path without horizontal scrolling. The selected sample index ties the rail values to the chart cursor.

Spacing in the current stylesheet is expressed as repeated literal values rather than named space variables. The documented steps capture recurring gaps and insets from the existing layout; use them as the working rhythm. Large sections have generous vertical separation while chart, form, and table internals remain compact.

## Elevation & Depth

The main dashboard is flat at rest: white or pale tinted surfaces, thin green-gray borders, and tonal contrast define the work areas. A single subtle shadow lifts the centered sign-in panel; do not spread that treatment across the dashboard. Active rail nodes, series emphasis, and focus outlines supply state depth.

### Shadow Vocabulary
- **Sign-in panel**: 0 12px 30px rgba(30,73,63,.08); use only for the account panel.

## Shapes

The bench uses gently rounded panels (16px), smaller rounded controls (7–8px), and moderate corners for compact notices and cards (9–12px). Borders are thin and low-contrast. The sample rail uses circular nodes connected by a fine line; the raw node is amber and the evaluation node is filled teal.

## Components

### Buttons
- **Primary:** compact teal action with white text, 40px minimum height, 14px horizontal padding, and an 8px radius. Hover darkens the teal and lifts the control by 1px; keyboard focus uses the shared amber outline.
- **Quiet:** transparent background, deep teal text, a thin rule border, and pale teal hover fill.

### Inputs / Fields
- Numeric and text fields use white fill, dark ink, a thin green-gray stroke, 7px radius, and a 36px minimum height. Focus stays visible through the shared outline; authentication fields add a pale teal focus halo.

### Navigation
- The desktop navigation sits in the top bar with understated muted labels and a teal underline that grows on hover. At mobile widths it moves to its own horizontally scrollable row beneath the brand.

### Cards / Containers
- **Signal bench:** white surface, 16px radius, thin green-gray border, and compact internal padding; no resting shadow.
- **Control bench:** pale green surface with the same border and radius; it sits beside the plot on desktop and follows it on mobile.

### Sample Rail
The rail is the signature component: one shared sample index drives the raw comparison, reference, noisy signal, both filter values, chart cursor, and evaluation. The four interactive signal stages can highlight their corresponding chart series; the raw entry stays static and includes its offset from grid time.

**The Shared Sample Rule.** Keep the selected sample's time index linked from its nearest valid raw reading and displayed offset through the cleaned grid, one shared noise value, both filter outputs, and the evaluation.

### Signal Legend
The compact legend maps reference to teal, noisy to amber with a dashed stroke, Moving Average to green-teal, and Butterworth to blue. Its controls toggle series visibility and can emphasize a selected stage.

## Do's and Don'ts

### Do:
- **Do** keep the page light, with teal as the primary interaction and measurement color.
- **Do** preserve the stable signal palette and use dashed styling for the noisy line.
- **Do** keep the sample rail tied to one selected index and show the raw reading's time offset.
- **Do** stack the sample rail vertically on mobile and respect reduced-motion preferences.

### Don't:
- **Don't** imply that the nearest valid raw reading always lands exactly on the grid timestamp.
- **Don't** change signal colors between the plot, legend, and explanatory labels.
- **Don't** turn the mobile sample rail into a horizontally scrolling strip.
- **Don't** apply broad ambient shadows to the dashboard work surfaces.
