'use strict';
// The window of Java Alloy's Execute > Show Parse Tree (Browsable.showAsTree):
// the nodes of the parse tree of a model, with their subnodes asked from the
// language server when a node is opened. Clicking a node selects its place
// in the source, as Java's editor shades it (SimpleGUI.do_action).
import * as vscode from 'vscode';
import { LanguageClient } from 'vscode-languageclient';

/** A node as the language server's ShowParseTree and ParseTreeSubnodes send it. */
export interface ParseTreeNode {
	id: number;
	html: string;
	hasSubnodes: boolean;
	location: { uri: string; range: { start: { line: number; character: number }; end: { line: number; character: number } } } | null;
}

/**
 * VS Code's TreeItemLabel (VS Code 1.49 and later, which the engine
 * requirement covers), which the type definitions of this extension lack.
 */
export interface TreeItemLabel {
	label: string;
	highlights?: [number, number][];
}

/** The HTML of a node as text, and the ranges of the text that the HTML shows in bold. */
export function htmlToLabel(html: string): TreeItemLabel {
	const highlights: [number, number][] = [];
	let label = '';
	let boldStart = -1;
	const pattern = /<(\/?)(b|i)>|&(lt|gt|amp|apos|quot|#\d+);|[^<&]+|[<&]/g;
	let m: RegExpExecArray | null;
	while ((m = pattern.exec(html)) !== null) {
		if (m[2] === 'b') {
			if (m[1] === '') boldStart = label.length;
			else if (boldStart >= 0) { highlights.push([boldStart, label.length]); boldStart = -1; }
		} else if (m[2] === 'i') {
			// VS Code tree labels have no italics.
		} else if (m[3] !== undefined) {
			const entity = m[3];
			if (entity === 'lt') label += '<';
			else if (entity === 'gt') label += '>';
			else if (entity === 'amp') label += '&';
			else if (entity === 'apos') label += "'";
			else if (entity === 'quot') label += '"';
			else label += String.fromCharCode(parseInt(entity.substring(1), 10));
		} else {
			label += m[0];
		}
	}
	return { label, highlights: highlights.filter(([a, b]) => b > a) };
}

export class ParseTreeProvider implements vscode.TreeDataProvider<ParseTreeNode> {
	private root: ParseTreeNode | undefined;
	private readonly changed = new vscode.EventEmitter<ParseTreeNode | undefined>();
	readonly onDidChangeTreeData = this.changed.event;

	constructor(private readonly client: () => LanguageClient) { }

	/** Shows the tree whose root the language server sent. */
	show(root: ParseTreeNode): void {
		this.root = root;
		this.changed.fire(undefined);
	}

	getTreeItem(node: ParseTreeNode): vscode.TreeItem {
		const item = new vscode.TreeItem(htmlToLabel(node.html) as any,
			node.hasSubnodes ? (node === this.root ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed)
				: vscode.TreeItemCollapsibleState.None);
		if (node.location)
			item.command = { command: 'alloy.parseTreeSelect', title: 'Select', arguments: [node] };
		return item;
	}

	async getChildren(node?: ParseTreeNode): Promise<ParseTreeNode[]> {
		if (!node) return this.root ? [this.root] : [];
		return await this.client().sendRequest<ParseTreeNode[]>('ParseTreeSubnodes', [node.id]);
	}
}

/** Selects the place of a node in its file, opening the file when needed. */
export async function selectParseTreeNode(node: ParseTreeNode): Promise<void> {
	if (!node.location) return;
	const r = node.location.range;
	const range = new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);
	const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(node.location.uri));
	const editor = await vscode.window.showTextDocument(document, { preserveFocus: true, preview: true, selection: range });
	editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
}
