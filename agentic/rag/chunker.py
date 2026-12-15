"""Split curated guidance Markdown into cited chunks.

File format: metadata lines at the top (Title, Topic, Source name,
Source URL, Note), then Markdown body. Chunks follow headings, so a
citation can point to a document and a section.
"""
from __future__ import annotations

import os
import re
from dataclasses import dataclass

KNOWLEDGE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "knowledge")


@dataclass
class Chunk:
    chunk_id: str
    title: str
    topic: str
    section: str
    text: str
    source_name: str
    source_url: str
    source_note: str

    def to_dict(self) -> dict:
        return {
            "chunk_id": self.chunk_id,
            "title": self.title,
            "topic": self.topic,
            "section": self.section,
            "text": self.text,
            "source_name": self.source_name,
            "source_url": self.source_url,
            "source_note": self.source_note,
        }


def _parse_file(path: str) -> list[Chunk]:
    with open(path, encoding="utf-8") as fh:
        raw = fh.read()
    meta: dict[str, str] = {}
    body_lines: list[str] = []
    in_meta = True
    for line in raw.splitlines():
        match = re.match(r"^(Title|Topic|Source name|Source URL|Note):\s*(.+)$", line.strip())
        if in_meta and match:
            meta[match.group(1)] = match.group(2).strip()
        elif line.strip() == "---":
            in_meta = False
        else:
            in_meta = False
            body_lines.append(line)

    slug = os.path.splitext(os.path.basename(path))[0]
    chunks: list[Chunk] = []
    section = "Overview"
    buffer: list[str] = []

    def flush() -> None:
        text = " ".join(part.strip() for part in buffer if part.strip())
        text = re.sub(r"\s+", " ", text).strip()
        if len(text) < 40:
            return
        chunks.append(Chunk(
            chunk_id=f"{slug}#{len(chunks) + 1}",
            title=meta.get("Title", slug),
            topic=meta.get("Topic", "general"),
            section=section,
            text=text,
            source_name=meta.get("Source name", "unknown"),
            source_url=meta.get("Source URL", "unknown"),
            source_note=meta.get("Note", ""),
        ))

    for line in body_lines:
        if line.startswith("## "):
            flush()
            buffer = []
            section = line[3:].strip()
        elif line.startswith("# "):
            continue
        else:
            buffer.append(line)
    flush()
    return chunks


def load_chunks(knowledge_dir: str = KNOWLEDGE_DIR) -> list[Chunk]:
    chunks: list[Chunk] = []
    for name in sorted(os.listdir(knowledge_dir)):
        if name.endswith(".md") and name.lower() != "readme.md":
            chunks.extend(_parse_file(os.path.join(knowledge_dir, name)))
    return chunks
