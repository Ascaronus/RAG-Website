"""Regression cases for localized prose around code and links."""

import unittest

from lxml import html
from paragraphs import boundaries, identify, overrides, replace


class ParagraphTests(unittest.TestCase):
    def test_move_link_and_keep_code(self):
        tree = html.fragment_fromstring(
            '<p>See <a href="x.md">x</a> for <code>foo()</code>.</p>',
            create_parent="div",
        )
        block = tree[0]
        catalog = {"X.html": {identify(block): "{1} — see {0}."}}
        self.assertEqual(overrides(tree, "Y.html", catalog), [])
        for node, value in overrides(tree, "X.html", catalog):
            replace(node, value)
        self.assertEqual(block.text_content(), "foo() — see x.")
        self.assertEqual(block[0].tag, "code")
        self.assertEqual(block[1].get("href"), "x.md")
        self.assertFalse(overrides(tree, "X.html", catalog))

    def test_missing_or_duplicated_slots_are_rejected(self):
        block = html.fromstring("<p><code>a</code> and <code>b</code></p>")
        for invalid in ("{0}", "{1}{1}", "{0}{2}"):
            with self.assertRaises(ValueError):
                replace(block, invalid)

    def test_nested_list_survives(self):
        block = html.fromstring("<li>Text <code>x</code><ul><li>Keep</li></ul></li>")
        replace(block, "Value {0}")
        self.assertEqual(block.xpath("string(ul/li)"), "Keep")

    def test_split_parentheses(self):
        self.assertEqual(boundaries("see (", "voir"), "voir (")
        self.assertEqual(boundaries(") and", "und"), ") und")
        self.assertEqual(boundaries("value).", "valeur."), "valeur).")
        self.assertEqual(boundaries("value", "value)"), "value")
        self.assertEqual(boundaries("value", "値（既定）"), "値（既定）")


if __name__ == "__main__":
    unittest.main()
