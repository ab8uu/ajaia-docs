"""Document content handling: HTML sanitising, file import and Markdown export.

Shared documents are rendered in other users' browsers, so every piece of HTML
that enters storage (editor saves and imported files) passes through
`sanitize_html` with an allow-list that matches what the editor can produce.
"""

import html
import io
import re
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
    "mark",
    "a",
}

# Attributes the editor produces: links, checklists (TipTap task lists) and
# text alignment. Style is limited to text-align by `filter_style_properties`.
ALLOWED_ATTRIBUTES = {
    "a": {"href"},
    "ul": {"data-type"},
    "li": {"data-type", "data-checked"},
    "p": {"style"},
    "h1": {"style"},
    "h2": {"style"},
    "h3": {"style"},
}


class UnsupportedFileError(ValueError):
    pass


def sanitize_html(raw: str) -> str:
    return nh3.clean(
        raw,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        filter_style_properties={"text-align"},
        url_schemes={"http", "https", "mailto"},
        link_rel="noopener noreferrer nofollow",
    )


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


# The editor wraps each list item's text in <p>; unwrap single paragraphs so
# items export as "- item" rather than a bullet followed by a separate paragraph.
_LIST_ITEM_PARAGRAPH = re.compile(r"(<li[^>]*>)<p>((?:(?!</?p>).)*)</p>(</li>)", re.S)


def html_to_markdown(content: str) -> str:
    content = _LIST_ITEM_PARAGRAPH.sub(r"\1\2\3", content)
    # Checklist items become GitHub-style "[ ]" / "[x]" items.
    content = content.replace('data-checked="true">', 'data-checked="true">[x] ').replace(
        'data-checked="false">', 'data-checked="false">[ ] '
    )
    return markdownify(content, heading_style="ATX", bullets="-").strip() + "\n"
