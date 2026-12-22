## 0.1.11 (Buffadoo)

- Each step of a trace has the name of the predicate that the `run` command requires at that step, written as words, as in "set up infusion relay" for `setUpInfusionRelay`. Its arguments are in brackets. Other predicates that also hold for the step are behind "N others also hold".
- In the trace on the left a state is a box with its values, and a step is an arrow between two states with its name and what it changes.
- A step for which the model has no predicate says so, and a step that changes nothing is marked.
- The magic layout of a trace no longer projects over a type, which hid the atoms that change.
- Names in cards, arrows and lists have no module path. The tooltip shows it.
- A model that a command can run no longer has errors about ambiguous names in the editor, and has its Execute links.

## 0.1.10 (Buffadoo)

- The modern theme draws the graph itself: atoms are cards with their values in two columns, arrows are curved lines with a label, and many unchanged values are folded.
- An atom is at the same place before and after a step. A changed value shows the old and the new one, and "+" and "−" mark the arrows that the step adds and removes.
- Dragging moves a card or the graph, the wheel moves it and with Ctrl or Cmd zooms, and pointing at a card shows its arrows.
- The toolbar is above the whole page, and the trace shows changes in fewer words.

## 0.1.9 (Buffadoo)

- The visualizer has a modern look in the colours and the font of VS Code, also in a dark theme. One toolbar replaces the menu bar, the buttons with images and the overview of the states, and the trace on the left is a timeline. The menus of the menu bar are under "⋯".
- "Modern Theme" in the Theme menu switches between the modern look and the look of Java's Alloy. The setting is `alloy.modernTheme`.
- With the light colours a red arrow always means that two relations contradict each other. Its label says which, as in "workInstruction contradicts versions".

## 0.1.8 (Buffadoo)

- "Draw inside" in the toolbar draws the atoms of a relation inside each other, such as the versions of a work instruction. The values of an atom are lines in its box, with the value before and after a step. The list has the relations by which each atom has at most one whole. The theme panel has the choice for every relation, and a theme file saves it.
- An arrow from a part back to its whole is hidden. When it goes to another atom, it is thick and red.
- The graph has light colours with a darker border. "Light colours" in the projection menu turns this off.

## 0.1.7 (Buffadoo)

- A step is named after its action, such as `sendForReview[QualitySystemVersion0]`, and no longer after the test predicate that uses the action.
- The graph and the column show the changes that the predicate of the step is about. The rest is in a closed tree "Other changes" in the column. "Only the changes of the predicate" in the projection menu turns this off.
- The names of sigs and atoms are without the path of their module, unless two sigs have the same name.
- For a sig with many atoms the column shows only the atoms that it got and lost.

## 0.1.6 (Buffadoo)

- The predicates of a step stand out: as a colored label between the states in the column, and in a bar above the graphs.

## 0.1.5 (Buffadoo)

- The graph shows the sig of each atom with its parents, as in "Version extends Entity". "Sig and parents of each atom" in the projection menu turns this off.

## 0.1.4 (Buffadoo)

- The states of a trace list only what changed. What stayed the same is in a closed tree of sigs, atoms and fields.
- When nothing changes in a step, the visualizer shows the whole instance once.
- The toolbar and the menus of the visualizer look and work as in Java's Alloy: images, tool tips, keys, the Window menu with the open instances, and the arrow keys in a menu.

## 0.1.3 (Buffadoo)
- The menus of the visualizer work as a menu bar: only one is open at a time, a second click or Escape closes it, and moving the mouse goes to the next menu. Export To opens when the mouse is on it.

## 0.1.2 (Buffadoo)

- The visualizer shows a trace in a column on the left: the variables of each state, with what changed since the state before. The graphs on the right show the states before and after the step.
- Each step of the trace shows the predicates of the model that hold for it, with their arguments, such as `delete[File2]`. These are the predicates that refer to the next state with `'` or `after`.
- The arrow keys walk through the steps of the trace; Home and End go to the first and the last one.
- "Only what changed" in the projection menu hides the atoms and the arrows that are the same in both states. It is on at first; turn it off to see the full instance.

## 0.1.1 (Buffadoo)
- The visualizer shows a graph at the scale that fits the panel, also after the panel changes size, until you zoom in or out.
- An instance that you open gets the Magic Layout, unless you loaded, changed or reset the theme.

## 0.1.0 (Buffadoo)
- First version by Buffadoo, based on version 0.8.1 of the Alloy extension by Arash Sahebolamri. The version numbers start again at 0.1.0; the versions below are those of the original extension.
- The extension includes the C++ version of Alloy and runs its language server by default, so Java is no longer needed for editing, running commands and the visualizer.
- Added the setting `alloy.languageServerPath`, which names another program of the C++ version of Alloy.
- Added the setting `alloy.useJavaLanguageServer`, which runs the language server of Java Alloy instead, for testing.
- Added the visualizer in VS Code, with the C++ language server.
- The visualizer and the output of commands stay visible when their panel moves to another window.
- Added the commands Execute Latest Command, Show Metamodel and Show Parse Tree.
- Added syntax highlighting for Alloy 6, with the temporal keywords. The extension no longer needs the extension alloy-vscode.

## 0.8.1
- Updated to work with Alloy 6.3

## 0.7.1
- Fixed a bug where the LSP server would start before the client was ready and then die.

## 0.7.0
- Updated bundled Alloy to version 6.1, thanks to great work by Alejandro Serrano.

## 0.6.0
- Updated bundled Alloy to version 5.1
- Cleaned up the side panel output

## 0.5.0
- Added support for Alloy Markdown files

## 0.4.0
- Added the command `executeCommandUnderCursor` (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> <kbd>E</kbd>)
- Added key bindings for Alloy extension commands

## 0.3.0
- Added document and workspace symbol search support

## 0.2.0
- Improved find references support
- Implemented full rename support
- Added hover, definition, and rename support for macros

## 0.1.5
- Added `Find All References` support

## 0.1.4
- Performance improvements
- Added the option to highlight commands as links : `alloy.commandHighlightMode`
- Added limited renaming support
- Added "Open latest instance" command

## 0.1.3
- Support for unsat cores
- Support for `Go to definition` to built-in definitions (Ordering, etc.) 

## 0.1.2
- Improvements to `Go to definition` and hover support
- Updated bundled Alloy analyzer 

## 0.1.0
- Added `Go to definition` and hover support

## 0.0.3
- Added "List Alloy Commands" and "Execute All Alloy Commands" commands

## 0.0.1
- Initial release

