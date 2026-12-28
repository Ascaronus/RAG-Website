"""Review a complete paragraph, keeping inline code and links as movable slots."""

import re
from copy import deepcopy

from source import key

SLOT = re.compile(r"\{(\d+)\}")
BLOCKS = (
    ".//p|.//h2|.//h3|.//h4|.//h5|.//td|.//th|.//li[not(./p)]|.//dt|.//dd"
)
NESTED = {"ul", "ol", "pre", "table", "blockquote", "details"}
INLINE = {"code", "a", "kbd", "samp", "img", "br"}


def flatten(block):
    """Return normalized prose and original inline objects in reading order."""
    objects = []

    def descend(node):
        result = node.text or ""
        for child in node:
            if child.tag in NESTED:
                break
            if child.tag in INLINE:
                result += "{" + str(len(objects)) + "}"
                objects.append(child)
            else:
                result += descend(child)
            result += child.tail or ""
        return result

    return " ".join(descend(block).split()), objects


def identify(block):
    source, objects = flatten(block)
    signature = [source]
    for item in objects:
        signature.extend((item.tag, item.get("href", ""), item.text_content()))
    return key("\n".join(signature))


def replace(block, text):
    """Reinsert only nodes from the source. Translation text is never HTML."""
    _, objects = flatten(block)
    slots = [int(n) for n in SLOT.findall(text)]
    if sorted(slots) != list(range(len(objects))):
        raise ValueError(f"Missing or duplicate inline object in {text!r}")
    values = SLOT.split(text)
    block.text = values[0]
    for child in list(block):
        if child.tag in NESTED:
            break
        block.remove(child)
    for pos, idx in enumerate(slots):
        node = deepcopy(objects[idx])
        node.tail = values[2 * pos + 2]
        block.insert(pos, node)


def overrides(tree, route, catalog):
    entries = catalog.get(route, {})
    if not entries:
        return []
    result = []
    for block in tree.xpath(BLOCKS):
        text = entries.get(identify(block))
        if text:
            result.append((block, text))
    return result


def unmatched(text):
    """Find only parentheses that cross a markup boundary."""
    left, right = [], []
    for i, char in enumerate(text):
        if char in "(（":
            left.append(i)
        elif char in ")）":
            if left:
                left.pop()
            else:
                right.append(i)
    return left, right


def boundaries(source, translation):
    """Keep translated pairs intact, restoring punctuation split by inline nodes."""
    left, right = unmatched(source)
    opens, closes = unmatched(translation)
    if (len(left), len(right)) == (len(opens), len(closes)):
        return translation
    drop = set(opens + closes)
    result = "".join(c for i, c in enumerate(translation) if i not in drop).strip()
    # A closing mark can follow the last word of an aside begun in another node.
    for i in reversed(right):
        if i == 0 or not source[:i].strip(" )"):
            result = ")" + (" " if result[:1].isalnum() else "") + result
        else:
            body = result.rstrip(".,;:!?。！？，、；：")
            result = body + ")" + result[len(body):]
    for i in left:
        if i == 0:
            result = "(" + result
        else:
            result = result.rstrip() + " ("
    return result
