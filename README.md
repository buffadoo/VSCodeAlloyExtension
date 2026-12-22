This extension provides rich support for the [Alloy](http://alloytools.org/) specification language.

**Note:** This extension supports **Alloy 6**. If your specifications are not compatible with Alloy 6, use the [Alloy5 extension](https://marketplace.visualstudio.com/items?itemName=ArashSahebolamri.alloy5) instead.
## Features
- Running Alloy commands from VS Code (using mouse or key combo <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> <kbd>E</kbd>)
- Viewing results (instances/counterexamples)
- Editor integrated error reporting

![executing alloy commands](https://github.com/s-arash/VSCodeAlloyExtension/raw/master/media_readme/executing-commands.gif)

- Go to Definition 
- Support for Alloy Markdown files

![go to definition and markdown support](https://github.com/s-arash/VSCodeAlloyExtension/raw/master/media_readme/alloy-markdown2.gif)

- Find References 
- Rename (works across files)
<!-- ![rename](https://imgur.com/download/vw3Mpf7) -->
<!-- ![find references](https://imgur.com/download/LhpXCZX) -->

![ref, rename](https://github.com/s-arash/VSCodeAlloyExtension/raw/master/media_readme/demo-ref-rename2.gif)

- Document outline/symbol search
- Folder symbol search  

<!-- ![symbol](https://imgur.com/download/1booynh) -->
![symbol](https://github.com/s-arash/VSCodeAlloyExtension/raw/master/media_readme/demo-symbol3.gif)

- Syntax highlighting for Alloy 6, also in Alloy code blocks of Markdown files. Uninstall the extension alloy-vscode if you have it: its highlighting replaces this one and does not know the Alloy 6 keywords.

This extension includes the C++ version of Alloy, which runs the language server, the commands and the visualizer. For the Alloy editor window it also includes a [custom version](https://github.com/s-arash/org.alloytools.alloy/tree/ls) of the Alloy analyzer JAR that implements the Language Server Protocol.
## Tips

- To change Alloy settings (SAT solver, allow warnings, etc.) open the command palette (<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>), and find the command `Open Alloy Editor`. This will open the bundled Alloy analyzer.

- To execute the Alloy command under cursor, use the command `Execute Current Alloy Command` (key combo <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd> <kbd>E</kbd>).

- To select an Alloy command from a drop down menu, use the command `List Alloy Commands`.

- To execute all Alloy commands in an Alloy file, use the command `Execute All Alloy Commands`.

- Code lens can be disabled by changing the preference `alloy.commandHighlightMode` to `link` (a good option if you don't like the code moving vertically while you type).

## Requirements

- The package is for one platform, which its file name gives.
- Java (8 or higher) is needed only for the command `Open Editor`, and for the setting `alloy.useJavaLanguageServer`, which runs the language server of Java Alloy for testing.

## Credits

The original extension was written by [Arash Sahebolamri](https://github.com/s-arash/VSCodeAlloyExtension). This version is maintained by Buffadoo and is based on version 0.8.1 of the original.

It has the same commands as the original extension, so uninstall the original (`ArashSahebolamri.alloy`) before you install this one.
