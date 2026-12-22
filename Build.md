To build the extension, the custom Alloy JAR must be present in the extension directory.

The source code for the custom JAR is here: https://github.com/s-arash/org.alloytools.alloy/tree/ls.

To compare the syntax highlighting with the tokens of the C++ Alloy lexer:

```bash
ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" test/colouring.test.js <alloy program> <models>
```
