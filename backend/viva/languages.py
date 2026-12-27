"""Register a grammar, its extensions and declaration node types together."""
from importlib import import_module
from pathlib import Path
from tree_sitter import Language, Parser
from rest_framework.exceptions import ValidationError
import viva_engine

LANGUAGES = {
    "Python": ("python", [".py"], {"function_definition": "function", "class_definition": "class"}),
    "C++": ("cpp", [".cpp", ".cc", ".cxx", ".hpp", ".h"], {
        "function_definition": "function", "class_specifier": "class", "struct_specifier": "class"}),
    "Java": ("java", [".java"], {
        "method_declaration": "function", "constructor_declaration": "function",
        "class_declaration": "class", "interface_declaration": "class", "record_declaration": "class"}),
    "JavaScript": ("javascript", [".js", ".mjs", ".cjs"], {
        "function_declaration": "function", "method_definition": "function", "class_declaration": "class",
        "arrow_function": "function", "function_expression": "function", "generator_function_declaration": "function"}),
}
MAX_SIZE = 64 * 1024


def parse(upload):
    if not upload or not upload.size or upload.size > MAX_SIZE:
        raise ValidationError("Choose a nonempty file up to 64 KB.")
    if len(upload.name) > 160 or any(ord(c) < 32 for c in upload.name):
        raise ValidationError("Use a shorter, plain file name.")
    extension = Path(upload.name).suffix.lower()
    for language, (grammar, extensions, types) in LANGUAGES.items():
        if extension in extensions:
            break
    else:
        raise ValidationError("Choose a supported source file.")
    try:
        source = upload.read(MAX_SIZE + 1).decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValidationError("Save the file as UTF-8 text.")
    if not source.strip() or "\0" in source:
        raise ValidationError("Choose a text file that contains code.")
    data = source.encode()
    parser = Parser(Language(import_module("tree_sitter_" + grammar).language()))
    root = parser.parse(data).root_node
    if root.has_error:
        raise ValidationError(f"Check your {language} syntax and file extension.")
    try:
        symbols = viva_engine.analyze(root, types)
    except (ValueError, UnicodeError):
        raise ValidationError("This file is too complex. Try a smaller example.")
    if not symbols:
        if not any("comment" not in n.type for n in root.named_children):
            raise ValidationError("Add some executable statements or a function.")
        symbols = [dict(name="top-level code", kind="script", first=1, last=source.count("\n")+1,
                        start=0, end=len(data), calls=[], related=[], branches=0, priority=0)]
    return language, source, symbols[:24]


def context(source, symbols):
    """Send only selected excerpts, with direct dependencies when available."""
    data = source.encode()
    selected = symbols[:3]
    related = {name for item in selected for name in item["related"]}
    selected += [s for s in symbols[3:] if s["name"] in related][:2]
    return [dict(name=s["name"], code=data[s["start"]:s["end"]].decode()[:1800],
                 related=s["related"][:5]) for s in selected]
