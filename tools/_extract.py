# -*- coding: utf-8 -*-
"""One-off: pull the immutable pieces out of the original artifact.

Outputs:
  src/style.css   - all CSS (head reset + main sheet)
  src/icons.js    - ICONS map
  src/refdata.js  - verbatim reference datasets that do not change in v3
"""
import io, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, ".tmp", "original.html")
OUT = os.path.join(ROOT, "src")

raw = io.open(SRC, encoding="utf-8").read()
lines = raw.split("\n")

styles = re.findall(r"<style>(.*?)</style>", raw, re.S)
if len(styles) < 2:
    sys.exit("expected 2 <style> blocks, got %d" % len(styles))

with io.open(os.path.join(OUT, "style.css"), "w", encoding="utf-8", newline="\n") as f:
    f.write("/* HANZI QUEST — рисовая бумага и тушь. Извлечено из исходного артефакта. */\n")
    f.write(styles[0].strip() + "\n\n")
    f.write(styles[1].strip() + "\n")

m = re.search(r"const ICONS = \{(.*?)\n\};", raw, re.S)
if not m:
    sys.exit("ICONS block not found")
with io.open(os.path.join(OUT, "icons.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write("/* HANZI QUEST — иконки (stroke-набор 24x24). */\n")
    f.write("const ICONS = {" + m.group(1) + "\n};\n")

# 1-indexed inclusive line ranges in the original artifact
BLOCKS = [
    ("PARTS",       617, 628, "const PARTS = {"),
    ("TONE_INFO",   703, 709, "const TONE_INFO = {"),
    ("RADICALS",    710, 721, "const RADICALS = ["),
    ("STRUCTS",     722, 751, "const STRUCTS = ["),
    ("COMPOSE",     752, 761, "const COMPOSE = ["),
    ("STROKE_NAMES",762, 771, "const STROKE_NAMES = ["),
    ("STROKE_RULES",772, 780, "const STROKE_RULES = ["),
    ("STROKE_CHARS",781, 830, "const STROKE_CHARS = ["),
    ("GRAMMAR",     831, 881, "const GRAMMAR = ["),
    ("ACADEMY",     882, 888, "const ACADEMY = ["),
    ("CHALLENGES",  889, 894, "const CHALLENGES = ["),
    ("REVIEW_MODES",895, 899, "const REVIEW_MODES = ["),
    ("ALL_MODES",   900, 900, "const ALL_MODES"),
    ("SKILLS",      901, 907, "const SKILLS = ["),
    ("SKILL_IDS",   908, 908, "const SKILL_IDS"),
    ("LEVEL_TITLES",909, 909, "const LEVEL_TITLES"),
    ("TONE_MAP",    910, 935, "const TONE_MAP = {"),
    ("MARKS",       936, 943, "const MARKS = {"),
]

out = [
    "/* HANZI QUEST — справочные данные (тоны, ключи, структуры, штрихи, грамматика).",
    "   Извлечено из исходного артефакта без изменений; правьте осознанно. */",
]
for name, a, b, expect in BLOCKS:
    block = lines[a - 1:b]
    if not block or not block[0].strip().startswith(expect):
        sys.exit("block %s: expected %r at line %d, got %r" % (name, expect, a, block[0][:60] if block else ""))
    if not block[-1].rstrip().endswith(("];", "};", ";", "]", "}")):
        sys.exit("block %s: suspicious tail %r" % (name, block[-1][:60]))
    out.append("")
    out.extend(block)

with io.open(os.path.join(OUT, "refdata.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(out) + "\n")

print("refdata.js bytes:", os.path.getsize(os.path.join(OUT, "refdata.js")))
print("blocks:", len(BLOCKS))
