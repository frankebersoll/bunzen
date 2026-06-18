# Landing Page Template

## Styles

- hell: Weißer Hintergrund
- dunkel: Dunkler Hintergrund

## Layouts

- hero:
  - ::logo: h-top, v-left
  - ::overlay: opacity-50, helle Box, h-left, v-center
  - ::navbar: h-right, v-top
  - Props:
    - background: Vollflächiges Hintergrundbild (100vh, cover)

- two-columns: Zwei Spalten, je 50%
  - ::default: optional zentrierter Header (`.section-header`, text-center) **über** beiden Spalten
  - ::left: linke Spalte (Text/Bild)
  - ::right: rechte Spalte (Text/Bild)
  - Props:
    - image: Bild-URL
    - imageSide: left | right

---

layout: hero
style: hell

---

::default

# Willkommen bei bunzen

Deine neue Landing Page – direkt aus Markdown generiert.

---

layout: two-columns
style: dunkel

---

## Zweispaltiges Layout

::left

## Links

[bunzen auf GitHub](https://github.com)

::right

## Rechts

Das ist die rechte Spalte. Du kannst hier Text, Bilder oder Komponenten platzieren.

---

layout: footer
style: dunkel

---

::left

© 2026 bunzen. Alle Rechte vorbehalten.
::middle

[Impressum](impressum.md)
::right

Made with ❤️ and Bun

## Zweispaltiges Layout

::left

## Links

[bunzen auf GitHub](https://github.com)

::right

## Rechts

Das ist die rechte Spalte. Du kannst hier Text, Bilder oder Komponenten platzieren.

---

layout: footer
style: dunkel

---

::left

Meine Firma  
Musterstraße 1  
12345 Stadt

::middle

**Kontakt**

info@example.com

::right

[Impressum](/impressum.md) <!-- Link zu Unterseite -->
