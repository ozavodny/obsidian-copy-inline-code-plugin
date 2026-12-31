import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import {
	Decoration,
	DecorationSet,
	EditorView,
	PluginValue,
	ViewPlugin,
	ViewUpdate,
} from "@codemirror/view";
import { CopyWidget } from "./copy-code-widget";
import type { IconPosition } from "./icon-position";
import { shouldExclude } from "./regex-exclude";
import type { RegexFilters } from "./regex-exclude";

class CopyInlineCodeViewPlugin implements PluginValue {
	decorations: DecorationSet;
	constructor(
		view: EditorView,
		private readonly showOnHover: boolean,
		private readonly filters: RegexFilters,
		private readonly iconName: string,
		private readonly useLegacyIcon: boolean,
		private readonly iconPosition: IconPosition
	) {
		this.decorations = this.buildDecorations(view);
	}

	update(update: ViewUpdate) {
		if (
			update.docChanged ||
			update.viewportChanged ||
			syntaxTree(update.startState) !== syntaxTree(update.state)
		) {
			this.decorations = this.buildDecorations(update.view);
		}
	}

	private buildDecorations(view: EditorView): DecorationSet {
		const builder = new RangeSetBuilder<Decoration>();
		const showOnHover = this.showOnHover;
		const filters = this.filters;
		const iconName = this.iconName;
		const useLegacyIcon = this.useLegacyIcon;
		const iconPosition = this.iconPosition;

		for (const { from, to } of view.visibleRanges) {
			syntaxTree(view.state).iterate({
				from,
				to,
				enter(node) {
					// Obsidian also uses the inline-code token for fenced code in
					// quotes and callouts, but without an opening backtick token.
					const opening = node.node.prevSibling;
					if (
						!node.type.name.includes("formatting") &&
						node.type.name.split("_").includes("inline-code") &&
						opening?.name.includes("formatting-code_")
					) {
						const codeText = view.state.doc.sliceString(
							node.from,
							node.to
						);
						if (shouldExclude(codeText, filters)) {
							return;
						}
						// The closing backticks are missing while code is unclosed.
						const next = node.node.nextSibling;
						const end = next?.name.includes("formatting-code-end")
							? next.to
							: node.to;
						const widgetPosition =
							iconPosition === "left" ? opening.from : end;
						builder.add(
							widgetPosition,
							widgetPosition,
							Decoration.widget({
								widget: new CopyWidget(
									showOnHover,
									iconName,
									useLegacyIcon,
									iconPosition,
									codeText
								),
							})
						);
					}
				},
			});
		}

		return builder.finish();
	}
}

export const createCopyPlugin = (
	showOnHover: boolean,
	filters: RegexFilters,
	iconName: string,
	useLegacyIcon: boolean,
	iconPosition: IconPosition
) => {
	return ViewPlugin.define(
		(view: EditorView) =>
			new CopyInlineCodeViewPlugin(
				view,
				showOnHover,
				filters,
				iconName,
				useLegacyIcon,
				iconPosition
			),
		{
			decorations: (p) => p.decorations,
		}
	);
};
