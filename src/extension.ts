'use strict';
import * as vscode from 'vscode';
import {
	LanguageClient,
	LanguageClientOptions,
	ServerOptions,
	Executable,
	ExecutableOptions,
	StreamInfo,
	Middleware,
	Command,
	CancellationToken,
	ProvideCodeLensesSignature,
	ProvideDocumentLinksSignature,
	CodeLensRequest,
	CodeLensParams,
	DocumentLink,
	SymbolKind
} from 'vscode-languageclient';
import { ViewColumn } from 'vscode';

import net = require('net');
import fs = require('fs');
import { ChildProcess, spawn } from 'child_process';
import { TextDocument, Uri } from 'vscode';
import { log } from 'util';
import * as path from 'path';
import * as os from 'os';
import { ParseTreeNode, ParseTreeProvider, selectParseTreeNode } from './parseTree';

const ACTIVATION_DEBUG = false;

let lsProc: ChildProcess | undefined;
let client: LanguageClient;
let alloyWebViewContent: string;
let vizWebViewContent: string;
let latestInstanceLink : string | null = null;
let outputChannel: vscode.OutputChannel;

function isAlloyLangId (id : String) : boolean {
	return id === "alloy" || id === "markdown";
} 

// Add debug logging helper
function debugLog(message: string) {
    if (ACTIVATION_DEBUG) {
        outputChannel.appendLine(message);
    }
}

export async function activate(context: vscode.ExtensionContext) {
	outputChannel = vscode.window.createOutputChannel("Alloy Extension");
	outputChannel.show();

	// Keep only essential startup log
	debugLog("Alloy Extension Activating...");
	
	const alloyJar = context.asAbsolutePath("org.alloytools.alloy.dist.jar");
	outputChannel.appendLine("alloyJar: " + alloyJar);
	
	alloyWebViewContent = fs.readFileSync(context.asAbsolutePath("AlloyPanel.html")).toString();
	// The files that the page of the visualizer uses are put into it.
	const readFile = (name: string) => fs.readFileSync(context.asAbsolutePath(name)).toString();
	vizWebViewContent = readFile("VizPanel.html")
		.replace('<link rel="stylesheet" href="VizCards.css">', () => "<style>" + readFile("VizCards.css") + "</style>")
		.replace(/<script src="(VizLayout|VizCards)\.js"><\/script>/g, (_, name) => "<script>" + readFile(name + ".js") + "</script>");
	

	let disposable = vscode.commands.registerCommand('alloy.executeCommand', (uri: String, ind: number, line: number, char: number) => {
		debugLog(`executeCommand called with uri: ${uri}, ind: ${ind}, line: ${line}, char: ${char}`);
		if (typeof uri === 'string') {
			client.sendNotification("ExecuteAlloyCommand", [uri, ind, line, char]);
		}
	});
	context.subscriptions.push(disposable);

	disposable = vscode.commands.registerCommand('alloy.executeAllCommands', () => {
		debugger;
		let editor = vscode.window.activeTextEditor;
		if (editor && !editor.document.isUntitled && isAlloyLangId(editor.document.languageId)){
			client.sendNotification("ExecuteAlloyCommand", [editor.document.uri.toString(), -1, 0, 0]);
		}
	});
	context.subscriptions.push(disposable);
	outputChannel.appendLine("Command registered: alloy.executeAllCommands");
	
	disposable = vscode.commands.registerCommand('alloy.openAlloyEditor', () => {
		let editor = vscode.window.activeTextEditor;
		if(editor && !editor.document.isUntitled && isAlloyLangId(editor.document.languageId)){
			spawn("java", ["-jar", alloyJar, 'gui', editor.document.fileName] );
		}else{
			spawn("java", ["-jar", alloyJar] );
		}
	});
	context.subscriptions.push(disposable);
	outputChannel.appendLine("Registered openAlloyEditor command");
	
	disposable = vscode.commands.registerCommand('alloy.listCommands', () => {
		let editor = vscode.window.activeTextEditor;
		if(editor && !editor.document.isUntitled && isAlloyLangId(editor.document.languageId))
			client.sendNotification("ListAlloyCommands", editor.document.uri.toString());
	});
	context.subscriptions.push(disposable);


	// Execute > Execute Latest Command and Show Metamodel of Java Alloy's
	// editor window, which the C++ language server offers.
	disposable = vscode.commands.registerCommand('alloy.executeLatestCommand', () => {
		const editor = vscode.window.activeTextEditor;
		if (editor && !editor.document.isUntitled && isAlloyLangId(editor.document.languageId))
			client.sendNotification("ExecuteLatestAlloyCommand", [editor.document.uri.toString()]);
	});
	context.subscriptions.push(disposable);

	disposable = vscode.commands.registerCommand('alloy.showMetamodel', () => {
		const editor = vscode.window.activeTextEditor;
		if (editor && !editor.document.isUntitled && isAlloyLangId(editor.document.languageId))
			client.sendNotification("ShowMetamodel", [editor.document.uri.toString()]);
	});
	context.subscriptions.push(disposable);

	// Execute > Show Parse Tree of Java Alloy's editor window.
	const parseTree = new ParseTreeProvider(() => client);
	context.subscriptions.push(vscode.window.registerTreeDataProvider('alloyParseTree', parseTree));
	disposable = vscode.commands.registerCommand('alloy.showParseTree', async () => {
		const editor = vscode.window.activeTextEditor;
		if (!editor || editor.document.isUntitled || !isAlloyLangId(editor.document.languageId)) return;
		const root = await client.sendRequest<ParseTreeNode | null>("ShowParseTree", [editor.document.uri.toString()]);
		if (!root) return;
		parseTree.show(root);
		await vscode.commands.executeCommand('setContext', 'alloy.parseTreeShown', true);
		await vscode.commands.executeCommand('alloyParseTree.focus');
	});
	context.subscriptions.push(disposable);
	context.subscriptions.push(vscode.commands.registerCommand('alloy.parseTreeSelect', selectParseTreeNode));

	disposable = vscode.commands.registerCommand('alloy.openLatestInstance', () => {
		if(latestInstanceLink)
			openModel(latestInstanceLink);
		else
			// The text of Java Alloy's SimpleGUI.doShowLatest.
			vscode.window.showWarningMessage("No previous instances are available for viewing.");
	});
	context.subscriptions.push(disposable);

	disposable = vscode.commands.registerCommand('alloy.executeCommandUnderCursor', () => {
		const editor = vscode.window.activeTextEditor;
		let commandFound = false;
		if(editor && editor.selection.active){
			const cursor = editor.selection.active;
			const documentUri = editor.document.uri;
			const docCommands = commands.get(documentUri);
			if(docCommands){
				let command = 
					docCommands.find(codeLens => codeLens.range.contains(cursor) && 
									             codeLens.command!.arguments![0] === documentUri.toString());
				if (command){
					vscode.commands.executeCommand(command.command!.command, ...command.command!.arguments!);
					commandFound = true;
				}
			}
		}
		if(!commandFound){
			vscode.window.showWarningMessage("Cursor is not inside an Alloy command!");
		}
	});
	context.subscriptions.push(disposable);

	let port: number = Math.floor(randomNumber(49152, 65535));
	let serverExecOptions: ExecutableOptions = {stdio: "pipe"};
	// The C++ version of Alloy (alloy-cpp) runs the language server: the
	// program that the setting alloy.languageServerPath names, or else the
	// one in the extension. The Java Alloy jar runs it only when the setting
	// alloy.useJavaLanguageServer is on, for testing.
	const configuration = vscode.workspace.getConfiguration("alloy");
	const useJava: boolean = configuration.get("useJavaLanguageServer", false);
	const alloyProgram: string = configuration.get("languageServerPath", "") || context.asAbsolutePath(path.join("bin", "alloy"));
	let serverExec: Executable = !useJava ? {
		command: alloyProgram,
		args: ["ls", port.toString()],
		options: serverExecOptions
	} : {
		command: "java",
		args: ["-jar", alloyJar, "ls", port.toString()],
		options: serverExecOptions
	};
	const serverName = useJava ? "Java Alloy" : "C++ Alloy";
	outputChannel.appendLine("language server: " + serverExec.command + " " + serverExec.args!.join(" "));

	type nil = null | undefined;
	let commands : Map<Uri, vscode.CodeLens[] | nil> = new Map();
	let middleware: Middleware = {
		
		provideCodeLenses : ( document: TextDocument, token: CancellationToken, next: ProvideCodeLensesSignature) => {
			let mode = vscode.workspace.getConfiguration("alloy").get("commandHighlightMode", "") ;
			let res = next(document, token);
			debugLog(`CodeLens requested for ${document.uri}`);
			actOnProvideResult(res, codeLensRes => {
				if (codeLensRes) {
					codeLensRes.forEach(lens => {
						if (lens.command) {
							lens.command.command = 'alloy.executeCommand';
						}
					});
				}
				commands.set(document.uri, codeLensRes)
			});
			return mode === "codelens" ? res : [];
		},

		provideDocumentLinks : ( document: TextDocument, token: CancellationToken, next: ProvideDocumentLinksSignature) => {
			let mode  = vscode.workspace.getConfiguration("alloy").get("commandHighlightMode", "") ;
			return mode === "link" ? next(document, token) : [];
		}
	};

	let clientOptions: LanguageClientOptions = {
		documentSelector: [{ scheme: 'file', language: 'alloy' }, { scheme: 'file', language: 'markdown' }],
		middleware : middleware,
		// A model that can run then has no errors in the editor. Java's server has no such option.
		initializationOptions: { resolvesNamesAsCommands: true }
	};

	// Create the language client
	outputChannel.appendLine("starting language client on port " + port);
	client = new LanguageClient(
		'AlloyLanguageService',
		'Alloy Language Service',
		await createClientOwnedTCPServerOptions(port),
		clientOptions,
		false
	);

	// Register the notification handlers before starting the client
	client.onReady().then(() => {
		debugLog("Client ready, registering notification handlers...");
		
		client.onNotification("alloy/showExecutionOutput", (req: { message: string, messageType: number, bold: boolean }) => {
			postToLogPanel(req);
		});

		outputChannel.appendLine("About to register OpenModel handler");
		
		client.onNotification("alloy/commandsListResult", res => {
			let commands : {title: string, command: Command}[] = res.commands;
			let qpitems = commands.map(item => ({ label: item.title, command: item.command}));
			vscode.window.showQuickPick(qpitems, {canPickMany : false, placeHolder : "Select a command to execute"})
				.then(item => {
					vscode.commands.executeCommand(item!.command.command, ...item!.command.arguments!);
			});
			outputChannel.appendLine(JSON.stringify(res));
		});

		client.onNotification("alloy/OpenModel", (path) => {
			outputChannel.appendLine(`Handler triggered for OpenModel with path: ${path}`);
			
			// Keep error logging and essential process info
			const killProcess = spawn("pkill", ["-f", "viz"]);
			killProcess.on('close', () => {
				const vizProcess = spawn("java", ["-jar", alloyJar, 'viz', path]);
				
				vizProcess.on('error', (err) => {
					outputChannel.appendLine(`Error starting visualizer: ${err}`);
				});
			});
		});

		// The visualizer of the C++ language server: it sends the texts that
		// it needs measured by the webview, what the visualizer shows, and
		// the new drawing of a pane after a mouse event.
		client.onNotification("alloy/measureTexts", params => {
			postToVizPanel({ method: "measureTexts", data: params });
		});
		client.onNotification("alloy/showViz", params => {
			postToVizPanel({ method: "showViz", data: params });
		});
		// Java's VizGUI hides its window after doClose of the last instance
		// and after doCloseAll; the server has done the close already.
		client.onNotification("alloy/closeViz", () => {
			if (_vizPanel) {
				vizGraphId = null;
				_vizPanel.dispose();
			}
		});
		client.onNotification("alloy/showGraph", params => {
			postToVizPanel({ method: "showGraph", data: params });
		});

		outputChannel.appendLine("Notification handlers registered");
	});

	client.start();
	outputChannel.appendLine("LanguageClient started.");

	outputChannel.appendLine("Starting the Alloy process...");
	lsProc = spawn(serverExec.command, serverExec.args, serverExec.options);

	lsProc.on("exit", (code, signal) => {
		outputChannel.appendLine(serverName + " language server exited. code: " + code + (signal ? "; signal: " + signal : ""));
	});
	lsProc.on("error", (err) => {
		outputChannel.appendLine("ERROR CREATING ALLOY PROCESS: " + err);
		vscode.window.showErrorMessage((useJava ?
										"Could not start the Alloy process, make sure Java is installed and included in PATH." :
										"Could not start the Alloy language server " + alloyProgram + ".") +
										" Error: " + err.message);
	});
	if (lsProc.pid){
		outputChannel.appendLine(serverName + " language server started. PID: " + lsProc.pid);
	}

	lsProc.stdout.on("data", data => {
		const message = data.toString();
		if (!message.includes("thread:") && !message.includes("link message!!!")) {
			debugLog(`Server: ${message}`);
		}
	});
	lsProc.stderr.on("data", data => {
		const message = data.toString();
		if (message.includes("ERROR") || message.includes("WARN")) {
			outputChannel.appendLine(`Server error: ${message}`);
		}
	});

	// VS Code loads the page of a panel again when the panel moves to another
	// window. A page says that it is ready each time it is loaded, and then
	// gets all messages that it needs to show the same as before.
	let _webViewPanel: vscode.WebviewPanel | null;
	let logPanelReady = false;
	let logMessages: any[] = [];
	const postToLogPanel = (message: any) => {
		const panel = getWebViewPanel();
		logMessages.push(message);
		if (logPanelReady)
			panel.webview.postMessage(message);
	};
	let getWebViewPanel = () => {
		if (_webViewPanel) {
			if (!_webViewPanel.visible) {
				_webViewPanel.reveal(_webViewPanel.viewColumn, true);
			}
			return _webViewPanel;
		}

		// Only log when creating a new panel
		debugLog("Creating new WebView panel");
		
		let webViewPanelOptions: vscode.WebviewOptions & vscode.WebviewPanelOptions = {
			enableScripts: true,
			retainContextWhenHidden: true,
			localResourceRoots: [
				vscode.Uri.file(context.extensionPath)
			],
			enableCommandUris: true
		};
		
		_webViewPanel = vscode.window.createWebviewPanel(
			"side bar", 
			"Alloy", 
			{viewColumn: vscode.ViewColumn.Beside, preserveFocus: false}, 
			webViewPanelOptions
		);

		logPanelReady = false;
		logMessages = [];
		_webViewPanel.webview.onDidReceiveMessage(handleWebViewMessage);
		_webViewPanel.webview.html = alloyWebViewContent;
		_webViewPanel.onDidDispose(() => {
			_webViewPanel = null;
		});

		return _webViewPanel;
	};

	// The panel of the visualizer of the C++ language server, and the messages
	// that make its page show the current view.
	let _vizPanel: vscode.WebviewPanel | null = null;
	let vizPanelReady = false;
	let vizViewMessages: any[] = [];
	// The visualizer that the panel shows, which the server forgets when
	// the panel closes.
	let vizGraphId: number | null = null;
	let vizModeSetFor: number | null = null;

	// An instance that the user opens gets the Magic Layout, unless the user
	// loaded, changed or reset the theme.
	let instanceOpened = false;
	let shownInstanceFile = "";
	let themeSetByUser = false;
	const themeChanges = ["themeText", "themeSelect", "themeClick", "themeValue", "drawInside"];
	// The first instance has light colours and shows the sigs of the atoms, and the first trace only
	// what the predicate of the step changed. After that the choices of the user in the projection menu
	// stay.
	let showSigsSet = false, predicateChangesOnlySet = false, changesOnlySet = false, lightColorsSet = false;
	function firstChoice(projection: { showsSigs?: boolean | null, predicateChangesOnly?: boolean | null, changesOnly?: boolean | null, lightColors?: boolean }): string | null {
		if (!lightColorsSet && typeof projection.lightColors === "boolean") {
			lightColorsSet = true;
			if (!projection.lightColors)
				return "lightColors";
		}
		if (!showSigsSet && typeof projection.showsSigs === "boolean") {
			showSigsSet = true;
			if (!projection.showsSigs)
				return "showSigs";
		}
		if (!predicateChangesOnlySet && typeof projection.predicateChangesOnly === "boolean") {
			predicateChangesOnlySet = true;
			if (!projection.predicateChangesOnly)
				return "predicateChangesOnly";
		}
		if (!changesOnlySet && typeof projection.changesOnly === "boolean") {
			changesOnlySet = true;
			if (!projection.changesOnly)
				return "changesOnly";
		}
		return null;
	}
	let focusVisualizer = false;
	function openModel(link: string) {
		instanceOpened = true;
		focusVisualizer = true;
		client.sendNotification("OpenModel", link);
	}
	// A projection hides the atoms of a type, which can be those that a step changes, so the graphs of a
	// trace have none until the user chooses one.
	let showsTrace = false;
	function magicLayout(id: number) {
		return { id: id, action: "magicLayout", withoutProjection: showsTrace };
	}
	function needsMagicLayout(view: { file: string, themeFile: string }): boolean {
		const isNewInstance = instanceOpened && view.file !== shownInstanceFile;
		instanceOpened = false;
		shownInstanceFile = view.file;
		return isNewInstance && !themeSetByUser && !view.themeFile;
	}

	// The Theme menu and the Magic Layout button of Java's VizGUI: the
	// questions that Java asks with OurDialog, and its file choosers. The
	// save dialog asks itself whether to replace a file that exists, which
	// Java asks with OurDialog.askOverwrite.
	const themeFilters = { ".thm theme files": ["thm"] };
	async function yesno(message: string, yes: string, no: string): Promise<boolean> {
		return await vscode.window.showWarningMessage(message, { modal: true }, yes, no) === yes;
	}
	// VizGUI.saveThemeFile: an empty file name asks the user for a file.
	async function saveThemeFile(id: number, file: string): Promise<string | undefined> {
		if (file.length === 0) {
			const uri = await vscode.window.showSaveDialog({ filters: themeFilters });
			if (!uri)
				return undefined;
			file = uri.fsPath;
		}
		client.sendNotification("VizAction", { id: id, action: "saveTheme", file: file });
		return file;
	}
	// A request "VizExport" to the server; an alert of Java's comes back as
	// "message".
	async function vizExport(params: any): Promise<any> {
		const result: any = await client.sendRequest("VizExport", params);
		if (result && result.message)
			await vscode.window.showErrorMessage(result.message, { modal: true });
		return result;
	}

	// File > Export To > Dot, XML and Predicate (VizGUI.doExportDot,
	// doExportXml and doExportPred).
	async function fileMenu(data: { id: number, item: string }) {
		// Java's doLoad asks for an ".xml instance file".
		if (data.item === "open") {
			const uris = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { ".xml instance files": ["xml"] } });
			if (uris && uris.length > 0) {
				instanceOpened = true;
				client.sendNotification("VizAction", { id: data.id, action: "open", file: uris[0].fsPath });
			}
			return;
		}
		if (data.item === "close" || data.item === "closeAll") {
			client.sendNotification("VizAction", { id: data.id, action: data.item });
			return;
		}
		if (data.item === "predicate") {
			const result = await vizExport({ id: data.id, export: "predicate" });
			if (result && typeof result.text === "string") {
				const doc = await vscode.workspace.openTextDocument({ content: result.text, language: "alloy" });
				await vscode.window.showTextDocument(doc, { preview: false });
			}
			return;
		}
		const filters: { [name: string]: string[] } = data.item === "dot" ? { ".dot graph files": ["dot"] } : { ".xml XML files": ["xml"] };
		const uri = await vscode.window.showSaveDialog({ filters: filters });
		if (uri)
			await vizExport({ id: data.id, export: data.item, file: uri.fsPath });
	}

	// "Export to PNG or PDF" of GraphViewer: the dialog shows what the server
	// gives first.
	async function exportDialog(data: { id: number, pane: number }) {
		const result = await vizExport({ id: data.id, export: "imageDialog", pane: data.pane });
		if (result && result.width !== undefined && _vizPanel)
			_vizPanel.webview.postMessage({ method: "exportDialog", data: { ...result, id: data.id, pane: data.pane } });
	}

	function exportDialogDone(close: boolean) {
		if (_vizPanel)
			_vizPanel.webview.postMessage({ method: "exportDialogDone", data: { close: close } });
	}

	// The OK button of the dialog: Java's checks, then the file.
	async function exportImage(data: any) {
		if (data.kind === "pdf") {
			if (data.dpi < 50 || data.dpi > 3000) {
				await vscode.window.showErrorMessage("The DPI must be between 50 and 3000.", { modal: true });
				exportDialogDone(false);
				return;
			}
		} else if (data.widthInPixel !== undefined && (data.widthInPixel > 4000 || data.heightInPixel > 4000)) {
			const answer = await vscode.window.showWarningMessage(
				"The image dimension (" + data.widthInPixel + "x" + data.heightInPixel + ") is very large. Are you sure?",
				{ modal: true }, "Yes", "No");
			if (answer !== "Yes") {
				exportDialogDone(false);
				return;
			}
		}
		exportDialogDone(true);
		const filters: { [name: string]: string[] } = data.kind === "pdf" ? { "PDF file": ["pdf"] } : { "PNG file": ["png"] };
		const uri = await vscode.window.showSaveDialog({ filters: filters });
		if (!uri)
			return;
		if (data.kind === "pdf") {
			const result = await vizExport({ id: data.id, export: "pdf", pane: data.pane, dpi: Math.trunc(data.dpi), file: uri.fsPath });
			if (result && !result.message && _vizPanel)
				_vizPanel.webview.postMessage({ method: "exportDone", data: { dpi: data.dpi } });
			return;
		}
		const drawing = await vizExport({ id: data.id, export: "pngDrawing", pane: data.pane, scale: data.scale });
		if (drawing && drawing.commands && _vizPanel)
			_vizPanel.webview.postMessage({ method: "renderPng", data: { id: data.id, pane: data.pane, scale: data.scale, dpi: data.dpi, file: uri.fsPath, drawing: drawing } });
	}

	async function pngPixels(data: any) {
		const result = await vizExport({ id: data.id, export: "png", pane: data.pane, scale: data.scale, dpi: data.dpi, file: data.file, pixels: data.pixels });
		if (result && !result.message && _vizPanel)
			_vizPanel.webview.postMessage({ method: "exportDone", data: { dpi: data.dpi } });
	}

	async function themeMenu(data: { id: number, item: string, themeFile: string, changedStates: number }) {
		const id = data.id;
		let themeFile = data.themeFile;
		switch (data.item) {
			case "load": {
				// VizGUI.doLoadTheme asks once for each state whose theme
				// changed since it was last saved.
				for (let i = 0; themeSetByUser && i < data.changedStates; i++) {
					const answer = await vscode.window.showWarningMessage(
						"The current theme has not been saved. Do you want to\ncancel the operation, close the file without saving, or save it and close?",
						{ modal: true },
						"Save", "Don't Save");
					if (answer === undefined)
						return;
					if (answer === "Save") {
						const saved = await saveThemeFile(id, themeFile);
						if (saved === undefined)
							return;
						themeFile = saved;
					}
				}
				const uris = await vscode.window.showOpenDialog({ filters: themeFilters, canSelectMany: false });
				if (uris && uris.length > 0) {
					themeSetByUser = true;
					client.sendNotification("VizAction", { id: id, action: "loadTheme", file: uris[0].fsPath });
				}
				break;
			}
			case "save":
				await saveThemeFile(id, themeFile);
				break;
			case "saveAs":
				await saveThemeFile(id, "");
				break;
			case "reset":
				if (await yesno("Are you sure you wish to clear all your customizations?", "Yes, clear them", "No, keep them")) {
					themeSetByUser = true;
					client.sendNotification("VizAction", { id: id, action: "resetTheme" });
				}
				break;
			case "magic":
				if (await yesno("This will clear your original customizations. Are you sure?", "Yes, clear them", "No, keep them")) {
					themeSetByUser = false;
					client.sendNotification("VizAction", magicLayout(id));
				}
				break;
		}
	}
	// The look of the visualizer: modern or as in Java's Alloy.
	function hasModernTheme(): boolean {
		return vscode.workspace.getConfiguration("alloy").get<boolean>("modernTheme", true);
	}
	context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
		if (_vizPanel && event.affectsConfiguration("alloy.modernTheme"))
			_vizPanel.webview.postMessage({ method: "modernTheme", data: { on: hasModernTheme() } });
	}));
	function postToVizPanel(message: any) {
		if (!_vizPanel) {
			vizPanelReady = false;
			vizViewMessages = [];
			_vizPanel = vscode.window.createWebviewPanel(
				"alloyVisualizer",
				"Alloy Visualizer",
				{ viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
				{ enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.file(context.extensionPath)] }
			);
			_vizPanel.webview.html = hasModernTheme() ? vizWebViewContent.replace("<body>", "<body class=\"modern\">") : vizWebViewContent;
			_vizPanel.webview.onDidReceiveMessage((req: { method: "ready" | "measuredTexts" | "viewerEvent" | "vizAction" | "themeMenu" | "fileMenu" | "exportDialog" | "exportImage" | "pngPixels" | "closeGraph" | "modernTheme", data: any }) => {
				switch (req.method) {
					case "ready":
						vizPanelReady = true;
						for (const viewMessage of vizViewMessages)
							_vizPanel!.webview.postMessage(viewMessage);
						break;
					case "measuredTexts":
						client.sendNotification("MeasuredTexts", req.data);
						break;
					case "viewerEvent":
						client.sendNotification("ViewerEvent", req.data);
						break;
					case "vizAction":
						// Java's VizGUI keeps the view in the preferences.
						if (req.data.action === "mode")
							context.globalState.update("alloy.vizMode", req.data.mode);
						if (themeChanges.includes(req.data.action))
							themeSetByUser = true;
						client.sendNotification("VizAction", req.data);
						break;
					case "themeMenu":
						themeMenu(req.data);
						break;
					case "fileMenu":
						fileMenu(req.data);
						break;
					case "exportDialog":
						exportDialog(req.data);
						break;
					case "exportImage":
						exportImage(req.data);
						break;
					case "pngPixels":
						pngPixels(req.data);
						break;
					case "modernTheme":
						vscode.workspace.getConfiguration("alloy").update("modernTheme", req.data.on, vscode.ConfigurationTarget.Global);
						break;
					case "closeGraph":
						client.sendNotification("CloseGraph", req.data);
						break;
				}
			});
			_vizPanel.onDidDispose(() => {
				_vizPanel = null;
				if (vizGraphId !== null)
					client.sendNotification("CloseGraph", { id: vizGraphId });
				vizGraphId = null;
			});
		} else if (!_vizPanel.visible) {
			_vizPanel.reveal(_vizPanel.viewColumn, true);
		}
		if (message.method === "showViz" || message.method === "measureTexts")
			vizGraphId = message.data.id;
		// The server answers each of these actions with the changed view.
		if (message.method === "showViz")
			showsTrace = typeof message.data.projection.changesOnly === "boolean";
		const choice = message.method === "showViz" ? firstChoice(message.data.projection) : null;
		if (choice !== null) {
			client.sendNotification("VizAction", { id: message.data.id, action: choice, on: true });
			return;
		}
		if (message.method === "showViz" && needsMagicLayout(message.data)) {
			client.sendNotification("VizAction", magicLayout(message.data.id));
			return;
		}
		if (message.method === "showViz") {
			if (message.data.file)
				_vizPanel.title = "Alloy Visualizer: " + path.basename(message.data.file);
			// A new visualizer shows the view last chosen, as Java's VizGUI
			// reads it from the preferences.
			const mode = context.globalState.get<string>("alloy.vizMode");
			if (message.data.id !== vizModeSetFor) {
				vizModeSetFor = message.data.id;
				if (mode && mode !== message.data.mode)
					client.sendNotification("VizAction", { id: message.data.id, action: "mode", mode: mode });
			}
		}
		// showViz replaces the whole view, and showGraph the drawing of one pane.
		if (message.method === "showViz") {
			vizViewMessages = [];
			// The arrow keys then work at once.
			if (focusVisualizer)
				_vizPanel.reveal(_vizPanel.viewColumn, false);
			focusVisualizer = false;
		}
		else if (message.method === "showGraph")
			vizViewMessages = vizViewMessages.filter(m => m.method !== "showGraph" || m.data.pane !== message.data.pane);
		vizViewMessages.push(message);
		if (vizPanelReady)
			_vizPanel.webview.postMessage(message);
	}

	// Separate message handler function
	function handleWebViewMessage(req: {method: "ready" | "model" | "stop" | "instanceCreated", data: any}) {
		switch (req.method) {
			case "ready":
				logPanelReady = true;
				for (const message of logMessages)
					_webViewPanel!.webview.postMessage(message);
				break;
			case "model":
				openModel(req.data.link);
				latestInstanceLink = req.data.link;
				break;
			case "instanceCreated":
				latestInstanceLink = req.data.link;
				break;
			case "stop":
				client.sendNotification("StopExecution");
				break;
		}
	}

	// class AlloyCommandsTreeDataProvider implements vscode.TreeDataProvider<String>{
	// 	onDidChangeTreeData?: vscode.Event<String | null | undefined> | undefined;		
		
	// 	getTreeItem(element: String): vscode.TreeItem | Thenable<vscode.TreeItem> {
	// 		throw new Error("Method not implemented.");
	// 	}
	// 	getChildren(element?: String | undefined): vscode.ProviderResult<String[]> {
	// 		client.sendNotification("ListAlloyCommands", vscode.window.activeTextEditor!.document.uri.toString());
	// 	}


	// }
	// vscode.window.registerTreeDataProvider("Alloy", bookmarkProvider);

}

// this method is called when the extension is deactivated
export function deactivate() {
	if (lsProc) {
		lsProc.kill();
	}
}

async function createClientOwnedTCPServerOptions(port: number): Promise<ServerOptions> {
	let continuation: Function;
	let rejectedContinuation: Function;
	let promise = new Promise((r, rejected) => {continuation = r; rejectedContinuation = rejected});
	let streamPromise : Promise<StreamInfo> = new Promise((resolve) => {
		net.createServer( socket => {
			let res: StreamInfo = { reader: <NodeJS.ReadableStream>socket, writer: socket };
			resolve(res);
		}).listen(port, "localhost", () => continuation())
		.on("error", (err) => {
			log("error listening: " + err);
			rejectedContinuation(err);
		});
	});
	await promise;
	let serverExec: ServerOptions = () => streamPromise;
	return serverExec;
}

function randomNumber(from : number, to: number){
	let newTo = Math.max(from, to);
	from = Math.min(from, to);
	to = newTo;
	let res = from + Math.random() * (to - from + 1);
	if(res > to) res = to;
	if (res < from) res = from;
	return res;
}


function isFunc(value: any): value is Function {
	return typeof value  === 'function';
}

function isThenable<T>(value: any): value is Thenable<T> {
	return value && isFunc(value.then);
}

function actOnProvideResult<T> (res: vscode.ProviderResult<T>, func : (res: T | null | undefined) => void ){
	if(isThenable<T>(res)){
		res.then(func);
	}else{
		func(<T | null | undefined> res);
	}
}