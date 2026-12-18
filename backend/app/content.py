"""Document content handling: HTML sanitising, file import and Markdown export.

Shared documents are rendered in other users' browsers, so every piece of HTML
that enters storage (editor saves and imported files) passes through
`sanitize_html` with an allow-list that matches what the editor can produce.
"""

import html
import io
from pathlib import PurePath

import mammoth
import markdown as md
import nh3
from markdownify import markdownify

from app.config import ALLOWED_UPLOAD_EXTENSIONS

ALLOWED_TAGS = {
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "h1",
    "h2",
    "h3",
    "ul",
    "ol",
    "li",
    "blockquote",
    "code",
    "pre",
    "hr",
}


class UnsupportedFileError(ValueError):
    pass


def sanitize_html(raw: str) -> str:
    return nh3.clean(raw, tags=ALLOWED_TAGS, attributes={})


def _text_to_html(text: str) -> str:
    paragraphs = [p.strip("\n") for p in text.replace("\r\n", "\n").split("\n\n")]
    parts = []
    for para in paragraphs:
        if not para.strip():
            continue
        lines = [html.escape(line) for line in para.split("\n")]
        parts.append(f"<p>{'<br>'.join(lines)}</p>")
    return "".join(parts) or "<p></p>"


def _decode_text(data: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-16"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise UnsupportedFileError("The file is not valid UTF-8 text.")


def import_file(filename: str, data: bytes) -> tuple[str, str]:
    """Convert an uploaded file into (title, sanitised HTML)."""
    path = PurePath(filename or "untitled")
    extension = path.suffix.lower()
    if extension not in ALLOWED_UPLOAD_EXTENSIONS:
        allowed = ", ".join(ALLOWED_UPLOAD_EXTENSIONS)
        raise UnsupportedFileError(f"Unsupported file type '{extension or 'none'}'. Allowed: {allowed}.")
    if not data:
        raise UnsupportedFileError("The file is empty.")

    if extension == ".txt":
        body = _text_to_html(_decode_text(data))
    elif extension == ".md":
        body = md.markdown(_decode_text(data), extensions=["sane_lists"])
    else:  # .docx
        try:
            body = mammoth.convert_to_html(io.BytesIO(data)).value
        except Exception as exc:  # mammoth raises several types for corrupt files
            raise UnsupportedFileError("The .docx file could not be read.") from exc

    title = path.stem.strip()[:200] or "Imported document"
    return title, sanitize_html(body) or "<p></p>"


def html_to_markdown(content: str) -> str:
    return markdownify(content, heading_style="ATX", bullets="-").strip() + "\n"
